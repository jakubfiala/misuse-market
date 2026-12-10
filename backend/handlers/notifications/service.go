// Package notifications stores and serves per-user in-app notifications.
package notifications

import (
	"encoding/json"
	"errors"
	"fmt"
	"time"

	"socialpredict/handlers/webpush"
	"socialpredict/logger"
	"socialpredict/models"

	"gorm.io/gorm"
)

const (
	ListLimit     = 100
	ExcerptLength = 140
)

var ErrNotFound = errors.New("notification not found")

// Notification is the API view, with the actor's profile, page title and comment excerpt resolved.
type Notification struct {
	ID               int64      `json:"id"`
	Kind             string     `json:"kind"`
	ActorUsername    string     `json:"actorUsername"`
	ActorDisplayName string     `json:"actorDisplayName"`
	ActorEmoji       string     `json:"actorEmoji"`
	TargetType       string     `json:"targetType"`
	TargetID         int64      `json:"targetId"`
	TargetTitle      string     `json:"targetTitle"`
	CommentID        int64      `json:"commentId,omitempty"`
	Outcome          string     `json:"outcome,omitempty"`
	Excerpt          string     `json:"excerpt"`
	Read             bool       `json:"read"`
	ReadAt           *time.Time `json:"readAt,omitempty"`
	CreatedAt        time.Time  `json:"createdAt"`
}

// Pusher delivers notifications to users' browsers (Web Push).
type Pusher interface {
	Deliver(msgs []webpush.Message)
}

type Service struct {
	db     *gorm.DB
	now    func() time.Time
	pusher Pusher
}

func NewService(db *gorm.DB) *Service {
	return &Service{db: db, now: time.Now}
}

// SetPusher makes every new notification also go out as a push message.
func (s *Service) SetPusher(p Pusher) { s.pusher = p }

// Create stores a notification.
func (s *Service) Create(n *models.Notification) error {
	return s.createMany([]models.Notification{*n})
}

// createMany stores notifications, skipping any addressed to their own actor.
// Every notification goes through here, including its Web Push delivery.
func (s *Service) createMany(ns []models.Notification) error {
	keep := ns[:0]
	for _, n := range ns {
		if n.Username != "" && n.Username != n.ActorUsername {
			keep = append(keep, n)
		}
	}
	if len(keep) == 0 {
		return nil
	}
	if err := s.db.CreateInBatches(keep, 500).Error; err != nil {
		return err
	}
	if s.pusher != nil {
		// In the background: a resolution can notify hundreds of bettors.
		go s.push(keep)
	}
	return nil
}

// PushMessage is the payload the service worker shows; its wording matches the notifications page.
type PushMessage struct {
	Title string `json:"title"`
	Body  string `json:"body"`
	URL   string `json:"url"`
	Tag   string `json:"tag"`
}

func (s *Service) push(rows []models.Notification) {
	items, err := s.decorate(rows)
	if err != nil {
		logger.LogError("Notifications", "push", err)
		return
	}
	msgs := make([]webpush.Message, 0, len(items))
	for i, n := range items {
		payload, err := json.Marshal(pushMessage(n))
		if err != nil {
			continue
		}
		msgs = append(msgs, webpush.Message{Username: rows[i].Username, Payload: payload})
	}
	s.pusher.Deliver(msgs)
}

func pushMessage(n Notification) PushMessage {
	title := n.TargetTitle
	if title == "" {
		title = "A market"
	}
	url := fmt.Sprintf("/markets/%d", n.TargetID)
	if n.TargetType == models.CommentTargetGroup {
		url = fmt.Sprintf("/markets/group/%d", n.TargetID)
	}
	msg := PushMessage{Title: "Casino Transmediale", URL: url, Tag: fmt.Sprintf("notification-%d", n.ID)}
	switch n.Kind {
	case models.NotificationCommentReply:
		// The display name only: usernames stay private.
		actor := n.ActorDisplayName
		if actor == "" {
			actor = "Someone"
		}
		msg.Title = actor + " replied to your comment"
		msg.Body = "On “" + title + "”"
		if n.Excerpt != "" {
			msg.Body += ": “" + n.Excerpt + "”"
		}
		msg.URL += fmt.Sprintf("#comment-%d", n.CommentID)
	case models.NotificationMarketResolved:
		msg.Title = "Market resolved"
		msg.Body = "“" + title + "” resolved"
		if n.Outcome != "" {
			msg.Body += " as " + n.Outcome
		}
		msg.Body += ". See how your bets did."
	default:
		msg.Body = "You have a new notification."
	}
	return msg
}

// NotifyMarketResolved tells everyone who bet on a market that it resolved.
func (s *Service) NotifyMarketResolved(marketID int64, resolver string) error {
	return s.notifyBettors(s.db.Where("market_id = ?", marketID), models.CommentTargetMarket, marketID, resolver)
}

// NotifyMarketGroupResolved sends one notification per bettor across all of the group's answers.
func (s *Service) NotifyMarketGroupResolved(groupID int64, resolver string) error {
	members := s.db.Model(&models.MarketGroupMember{}).Select("market_id").Where("group_id = ?", groupID)
	return s.notifyBettors(s.db.Where("market_id IN (?)", members), models.CommentTargetGroup, groupID, resolver)
}

func (s *Service) notifyBettors(bets *gorm.DB, targetType string, targetID int64, resolver string) error {
	var usernames []string
	if err := bets.Model(&models.Bet{}).Distinct("username").Pluck("username", &usernames).Error; err != nil {
		return err
	}
	ns := make([]models.Notification, 0, len(usernames))
	for _, u := range usernames {
		ns = append(ns, models.Notification{
			Username: u, Kind: models.NotificationMarketResolved, ActorUsername: resolver, TargetType: targetType, TargetID: targetID,
		})
	}
	return s.createMany(ns)
}

// NotifyCommentReply tells the parent comment's author about a reply.
func (s *Service) NotifyCommentReply(recipient string, reply models.MarketComment) error {
	return s.Create(&models.Notification{
		Username:      recipient,
		Kind:          models.NotificationCommentReply,
		ActorUsername: reply.Username,
		TargetType:    reply.TargetType,
		TargetID:      reply.TargetID,
		CommentID:     reply.ID,
	})
}

// List returns the newest notifications for a user.
func (s *Service) List(username string) ([]Notification, error) {
	var rows []models.Notification
	if err := s.db.Where("username = ?", username).Order("created_at DESC, id DESC").Limit(ListLimit).Find(&rows).Error; err != nil {
		return nil, err
	}
	return s.decorate(rows)
}

func (s *Service) UnreadCount(username string) (int64, error) {
	var count int64
	err := s.db.Model(&models.Notification{}).Where("username = ? AND read_at IS NULL", username).Count(&count).Error
	return count, err
}

func (s *Service) MarkRead(username string, id int64) error {
	res := s.db.Model(&models.Notification{}).Where("id = ? AND username = ?", id, username).
		Where("read_at IS NULL").Update("read_at", s.now())
	if res.Error != nil {
		return res.Error
	}
	if res.RowsAffected == 0 {
		// Already read is fine; someone else's or missing is not.
		var count int64
		if err := s.db.Model(&models.Notification{}).Where("id = ? AND username = ?", id, username).Count(&count).Error; err != nil {
			return err
		}
		if count == 0 {
			return ErrNotFound
		}
	}
	return nil
}

func (s *Service) MarkAllRead(username string) error {
	return s.db.Model(&models.Notification{}).Where("username = ? AND read_at IS NULL", username).Update("read_at", s.now()).Error
}

func (s *Service) decorate(rows []models.Notification) ([]Notification, error) {
	out := make([]Notification, len(rows))
	if len(rows) == 0 {
		return out, nil
	}
	actors, commentIDs := []string{}, []int64{}
	targets := map[string][]int64{}
	for _, r := range rows {
		actors = append(actors, r.ActorUsername)
		commentIDs = append(commentIDs, r.CommentID)
		targets[r.TargetType] = append(targets[r.TargetType], r.TargetID)
	}

	var users []models.User
	if err := s.db.Select("username", "display_name", "personal_emoji").Where("username IN ?", actors).Find(&users).Error; err != nil {
		return nil, err
	}
	profiles := map[string]models.User{}
	for _, u := range users {
		profiles[u.Username] = u
	}

	var comments []models.MarketComment
	if err := s.db.Select("id", "body", "hidden", "deleted").Where("id IN ?", commentIDs).Find(&comments).Error; err != nil {
		return nil, err
	}
	excerpts := map[int64]string{}
	for _, c := range comments {
		if !c.Hidden && !c.Deleted {
			excerpts[c.ID] = excerpt(c.Body)
		}
	}

	titles := map[string]map[int64]string{}
	outcomes := map[int64]string{} // single markets only; a group's outcome spans its answers
	for targetType, model := range map[string]any{models.CommentTargetMarket: &models.Market{}, models.CommentTargetGroup: &models.MarketGroup{}} {
		titles[targetType] = map[int64]string{}
		if len(targets[targetType]) == 0 {
			continue
		}
		var found []struct {
			ID               int64
			QuestionTitle    string
			ResolutionResult string
			YesLabel         string
			NoLabel          string
		}
		columns := "id, question_title"
		if targetType == models.CommentTargetMarket {
			columns += ", resolution_result, yes_label, no_label"
		}
		if err := s.db.Model(model).Select(columns).Where("id IN ?", targets[targetType]).Scan(&found).Error; err != nil {
			return nil, err
		}
		for _, f := range found {
			titles[targetType][f.ID] = f.QuestionTitle
			if targetType == models.CommentTargetMarket {
				outcomes[f.ID] = outcomeLabel(f.ResolutionResult, f.YesLabel, f.NoLabel)
			}
		}
	}

	for i, r := range rows {
		actor := profiles[r.ActorUsername]
		outcome := ""
		if r.Kind == models.NotificationMarketResolved && r.TargetType == models.CommentTargetMarket {
			outcome = outcomes[r.TargetID]
		}
		out[i] = Notification{
			ID: r.ID, Kind: r.Kind, ActorUsername: r.ActorUsername, ActorDisplayName: actor.DisplayName, ActorEmoji: actor.PersonalEmoji,
			TargetType: r.TargetType, TargetID: r.TargetID, TargetTitle: titles[r.TargetType][r.TargetID],
			CommentID: r.CommentID, Excerpt: excerpts[r.CommentID], Outcome: outcome, Read: r.ReadAt != nil, ReadAt: r.ReadAt, CreatedAt: r.CreatedAt,
		}
	}
	return out, nil
}

func excerpt(body string) string {
	runes := []rune(body)
	if len(runes) <= ExcerptLength {
		return body
	}
	return string(runes[:ExcerptLength-1]) + "…"
}

// outcomeLabel shows a binary result with the market's own answer labels.
func outcomeLabel(result, yesLabel, noLabel string) string {
	switch {
	case result == "YES" && yesLabel != "":
		return yesLabel
	case result == "NO" && noLabel != "":
		return noLabel
	}
	return result
}
