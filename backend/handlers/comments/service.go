// Package comments implements threaded, votable comments on market and market group pages.
package comments

import (
	"errors"
	"strings"
	"time"
	"unicode/utf8"

	"socialpredict/logger"
	"socialpredict/models"

	"gorm.io/gorm"
	"gorm.io/gorm/clause"
)

const (
	MaxBodyLength   = 2000
	AdminListLimit  = 200
	MaxCountTargets = 1000
)

var (
	ErrTargetNotFound  = errors.New("comment target not found")
	ErrCommentNotFound = errors.New("comment not found")
	ErrInvalidTarget   = errors.New("invalid comment target")
	ErrInvalidBody     = errors.New("comment body must be 1-2000 characters")
	ErrInvalidParent   = errors.New("parent comment is not on this page")
	ErrInvalidVote     = errors.New("vote must be -1, 0 or 1")
	ErrCommentHidden   = errors.New("comment has been removed")
	ErrNotAuthor       = errors.New("only the author can change this comment")
	ErrTooManyTargets  = errors.New("too many ids")
)

// Comment is the API view of a comment with its author profile and vote tally.
type Comment struct {
	ID            int64      `json:"id"`
	TargetType    string     `json:"targetType"`
	TargetID      int64      `json:"targetId"`
	TargetTitle   string     `json:"targetTitle,omitempty"`
	ParentID      *int64     `json:"parentId"`
	Username      string     `json:"username"`
	DisplayName   string     `json:"displayName"`
	PersonalEmoji string     `json:"personalEmoji"`
	Body          string     `json:"body"`
	Hidden        bool       `json:"hidden"`
	Deleted       bool       `json:"deleted"`
	EditedAt      *time.Time `json:"editedAt,omitempty"`
	HiddenBy      string     `json:"hiddenBy,omitempty"`
	HiddenAt      *time.Time `json:"hiddenAt,omitempty"`
	Score         int        `json:"score"`
	Upvotes       int        `json:"upvotes"`
	Downvotes     int        `json:"downvotes"`
	MyVote        int        `json:"myVote"`
	CreatedAt     time.Time  `json:"createdAt"`
}

// ReplyNotifier is told when someone replies to another user's comment.
type ReplyNotifier interface {
	NotifyCommentReply(recipient string, reply models.MarketComment) error
}

type Service struct {
	db       *gorm.DB
	notifier ReplyNotifier
	now      func() time.Time
}

// NewService builds the comments service; notifier may be nil.
func NewService(db *gorm.DB, notifier ReplyNotifier) *Service {
	return &Service{db: db, notifier: notifier, now: time.Now}
}

// List returns every comment on a page, oldest first. Hidden and deleted comments keep
// their place in the thread but lose their body and author, so replies stay readable.
func (s *Service) List(targetType string, targetID int64, viewer string) ([]Comment, error) {
	if err := s.requireTarget(targetType, targetID); err != nil {
		return nil, err
	}
	var rows []models.MarketComment
	if err := s.db.Where("target_type = ? AND target_id = ?", targetType, targetID).
		Order("created_at ASC, id ASC").Find(&rows).Error; err != nil {
		return nil, err
	}
	return s.decorate(rows, viewer, true)
}

func (s *Service) Create(targetType string, targetID int64, parentID *int64, username, body string) (*Comment, error) {
	body = strings.TrimSpace(body)
	if body == "" || utf8.RuneCountInString(body) > MaxBodyLength {
		return nil, ErrInvalidBody
	}
	if err := s.requireTarget(targetType, targetID); err != nil {
		return nil, err
	}
	var parent models.MarketComment
	if parentID != nil {
		err := s.db.Where("id = ? AND target_type = ? AND target_id = ?", *parentID, targetType, targetID).First(&parent).Error
		if errors.Is(err, gorm.ErrRecordNotFound) {
			return nil, ErrInvalidParent
		}
		if err != nil {
			return nil, err
		}
	}
	row := models.MarketComment{TargetType: targetType, TargetID: targetID, ParentID: parentID, Username: username, Body: body}
	if err := s.db.Create(&row).Error; err != nil {
		return nil, err
	}
	if parentID != nil && s.notifier != nil && !parent.Hidden && !parent.Deleted {
		// The reply is already saved; a failed notification must not fail it.
		if err := s.notifier.NotifyCommentReply(parent.Username, row); err != nil {
			logger.LogError("Comments", "Create", err)
		}
	}
	return s.one(row, username, true)
}

// Edit replaces the body of the caller's own comment.
func (s *Service) Edit(commentID int64, username, body string) (*Comment, error) {
	body = strings.TrimSpace(body)
	if body == "" || utf8.RuneCountInString(body) > MaxBodyLength {
		return nil, ErrInvalidBody
	}
	row, err := s.ownComment(commentID, username)
	if err != nil {
		return nil, err
	}
	now := s.now()
	row.Body, row.EditedAt = body, &now
	if err := s.db.Model(row).Select("body", "edited_at").Updates(row).Error; err != nil {
		return nil, err
	}
	return s.one(*row, username, true)
}

// Delete removes the text of the caller's own comment but keeps its place, so replies stay threaded.
func (s *Service) Delete(commentID int64, username string) (*Comment, error) {
	row, err := s.ownComment(commentID, username)
	if err != nil {
		return nil, err
	}
	row.Body, row.Deleted = "", true
	if err := s.db.Model(row).Select("body", "deleted").Updates(row).Error; err != nil {
		return nil, err
	}
	return s.one(*row, username, true)
}

func (s *Service) ownComment(commentID int64, username string) (*models.MarketComment, error) {
	row, err := s.get(commentID)
	if err != nil {
		return nil, err
	}
	if row.Username != username {
		return nil, ErrNotAuthor
	}
	if row.Hidden || row.Deleted {
		return nil, ErrCommentHidden
	}
	return row, nil
}

// Vote sets the user's vote on a comment: 1 up, -1 down, 0 clears it.
func (s *Service) Vote(commentID int64, username string, value int) (*Comment, error) {
	if value < -1 || value > 1 {
		return nil, ErrInvalidVote
	}
	row, err := s.get(commentID)
	if err != nil {
		return nil, err
	}
	if row.Hidden || row.Deleted {
		return nil, ErrCommentHidden
	}
	if value == 0 {
		err = s.db.Where("comment_id = ? AND username = ?", commentID, username).Delete(&models.MarketCommentVote{}).Error
	} else {
		err = s.db.Clauses(clause.OnConflict{
			Columns:   []clause.Column{{Name: "comment_id"}, {Name: "username"}},
			DoUpdates: clause.AssignmentColumns([]string{"value", "updated_at"}),
		}).Create(&models.MarketCommentVote{CommentID: commentID, Username: username, Value: value}).Error
	}
	if err != nil {
		return nil, err
	}
	return s.one(*row, username, true)
}

// Counts is the number of visible (not hidden or deleted) comments per page, by id. Pages without comments are left out.
type Counts struct {
	Markets map[int64]int64 `json:"markets"`
	Groups  map[int64]int64 `json:"groups"`
}

// CountVisible counts visible comments for many market and group pages in one query, for market cards.
func (s *Service) CountVisible(marketIDs, groupIDs []int64) (*Counts, error) {
	out := &Counts{Markets: map[int64]int64{}, Groups: map[int64]int64{}}
	if len(marketIDs)+len(groupIDs) > MaxCountTargets {
		return nil, ErrTooManyTargets
	}
	if len(marketIDs)+len(groupIDs) == 0 {
		return out, nil
	}
	targets := s.db.Where("1 = 0")
	if len(marketIDs) > 0 {
		targets = targets.Or("target_type = ? AND target_id IN ?", models.CommentTargetMarket, marketIDs)
	}
	if len(groupIDs) > 0 {
		targets = targets.Or("target_type = ? AND target_id IN ?", models.CommentTargetGroup, groupIDs)
	}
	var rows []struct {
		TargetType string
		TargetID   int64
		Count      int64
	}
	if err := s.db.Model(&models.MarketComment{}).Select("target_type, target_id, COUNT(*) AS count").
		Where("hidden = ? AND deleted = ?", false, false).Where(targets).
		Group("target_type, target_id").Scan(&rows).Error; err != nil {
		return nil, err
	}
	for _, r := range rows {
		if r.TargetType == models.CommentTargetGroup {
			out.Groups[r.TargetID] = r.Count
		} else {
			out.Markets[r.TargetID] = r.Count
		}
	}
	return out, nil
}

// AdminList returns the newest comments across all pages, unredacted.
func (s *Service) AdminList(hiddenOnly bool) ([]Comment, error) {
	query := s.db.Order("created_at DESC, id DESC").Limit(AdminListLimit)
	if hiddenOnly {
		query = query.Where("hidden = ?", true)
	}
	var rows []models.MarketComment
	if err := query.Find(&rows).Error; err != nil {
		return nil, err
	}
	out, err := s.decorate(rows, "", false)
	if err != nil {
		return nil, err
	}
	return out, s.attachTitles(out)
}

func (s *Service) SetHidden(commentID int64, hidden bool, admin string) (*Comment, error) {
	row, err := s.get(commentID)
	if err != nil {
		return nil, err
	}
	row.Hidden = hidden
	if hidden {
		now := s.now()
		row.HiddenBy, row.HiddenAt = admin, &now
	} else {
		row.HiddenBy, row.HiddenAt = "", nil
	}
	if err := s.db.Model(row).Select("hidden", "hidden_by", "hidden_at").Updates(row).Error; err != nil {
		return nil, err
	}
	return s.one(*row, "", false)
}

func (s *Service) requireTarget(targetType string, targetID int64) error {
	var model any
	switch targetType {
	case models.CommentTargetMarket:
		model = &models.Market{}
	case models.CommentTargetGroup:
		model = &models.MarketGroup{}
	default:
		return ErrInvalidTarget
	}
	var count int64
	if err := s.db.Model(model).Where("id = ?", targetID).Count(&count).Error; err != nil {
		return err
	}
	if count == 0 {
		return ErrTargetNotFound
	}
	return nil
}

func (s *Service) get(commentID int64) (*models.MarketComment, error) {
	var row models.MarketComment
	err := s.db.First(&row, commentID).Error
	if errors.Is(err, gorm.ErrRecordNotFound) {
		return nil, ErrCommentNotFound
	}
	if err != nil {
		return nil, err
	}
	return &row, nil
}

func (s *Service) one(row models.MarketComment, viewer string, redact bool) (*Comment, error) {
	out, err := s.decorate([]models.MarketComment{row}, viewer, redact)
	if err != nil {
		return nil, err
	}
	return &out[0], nil
}

// decorate joins author profiles and vote tallies onto comment rows.
func (s *Service) decorate(rows []models.MarketComment, viewer string, redact bool) ([]Comment, error) {
	out := make([]Comment, len(rows))
	if len(rows) == 0 {
		return out, nil
	}
	ids := make([]int64, len(rows))
	usernames := make([]string, 0, len(rows))
	for i, row := range rows {
		ids[i] = row.ID
		usernames = append(usernames, row.Username)
	}

	var users []models.User
	if err := s.db.Select("username", "display_name", "personal_emoji").Where("username IN ?", usernames).Find(&users).Error; err != nil {
		return nil, err
	}
	profiles := make(map[string]models.User, len(users))
	for _, u := range users {
		profiles[u.Username] = u
	}

	var tallies []struct {
		CommentID int64
		Value     int
		Votes     int
	}
	if err := s.db.Model(&models.MarketCommentVote{}).Select("comment_id, value, COUNT(*) AS votes").
		Where("comment_id IN ?", ids).Group("comment_id, value").Scan(&tallies).Error; err != nil {
		return nil, err
	}
	myVotes := map[int64]int{}
	if viewer != "" {
		var votes []models.MarketCommentVote
		if err := s.db.Where("comment_id IN ? AND username = ?", ids, viewer).Find(&votes).Error; err != nil {
			return nil, err
		}
		for _, v := range votes {
			myVotes[v.CommentID] = v.Value
		}
	}

	index := make(map[int64]int, len(rows))
	for i, row := range rows {
		index[row.ID] = i
		profile := profiles[row.Username]
		out[i] = Comment{
			ID: row.ID, TargetType: row.TargetType, TargetID: row.TargetID, ParentID: row.ParentID,
			Username: row.Username, DisplayName: profile.DisplayName, PersonalEmoji: profile.PersonalEmoji,
			Body: row.Body, Hidden: row.Hidden, Deleted: row.Deleted, EditedAt: row.EditedAt, HiddenBy: row.HiddenBy, HiddenAt: row.HiddenAt,
			MyVote: myVotes[row.ID], CreatedAt: row.CreatedAt,
		}
		if redact && (row.Hidden || row.Deleted) {
			out[i].Username, out[i].DisplayName, out[i].PersonalEmoji, out[i].Body, out[i].HiddenBy = "", "", "", "", ""
		}
	}
	for _, t := range tallies {
		c := &out[index[t.CommentID]]
		if t.Value > 0 {
			c.Upvotes += t.Votes
		} else {
			c.Downvotes += t.Votes
		}
		c.Score += t.Value * t.Votes
	}
	return out, nil
}

func (s *Service) attachTitles(comments []Comment) error {
	ids := map[string][]int64{}
	for _, c := range comments {
		ids[c.TargetType] = append(ids[c.TargetType], c.TargetID)
	}
	titles := map[string]map[int64]string{models.CommentTargetMarket: {}, models.CommentTargetGroup: {}}
	for targetType, model := range map[string]any{models.CommentTargetMarket: &models.Market{}, models.CommentTargetGroup: &models.MarketGroup{}} {
		if len(ids[targetType]) == 0 {
			continue
		}
		var rows []struct {
			ID            int64
			QuestionTitle string
		}
		if err := s.db.Model(model).Select("id, question_title").Where("id IN ?", ids[targetType]).Scan(&rows).Error; err != nil {
			return err
		}
		for _, r := range rows {
			titles[targetType][r.ID] = r.QuestionTitle
		}
	}
	for i := range comments {
		comments[i].TargetTitle = titles[comments[i].TargetType][comments[i].TargetID]
	}
	return nil
}
