// Package stafftags lets moderators and admins tag markets and market groups with free-form
// tags, and serves a live board of the markets carrying a tag.
package stafftags

import (
	"context"
	"errors"
	"regexp"
	"strings"
	"time"

	dmarkets "socialpredict/internal/domain/markets"
	"socialpredict/models"

	"gorm.io/gorm"
	"gorm.io/gorm/clause"
)

const (
	MaxTagsPerTarget = 20
	MaxTagLength     = 40
	// The board's sparklines show recent movement, not a market's whole life.
	HistoryPoints = 60
)

var (
	ErrNotFound = errors.New("market not found")
	tagPattern  = regexp.MustCompile(`^[\p{L}\p{N}][\p{L}\p{N} _.-]*$`)
)

// InvalidTagError carries the validation message for the form.
type InvalidTagError struct{ Message string }

func (e *InvalidTagError) Error() string { return e.Message }

type TagCount struct {
	Tag   string `json:"tag"`
	Count int64  `json:"count"`
}

type Point struct {
	T int64   `json:"t"` // unix milliseconds
	P float64 `json:"p"`
}

type BoardAnswer struct {
	MarketID    int64   `json:"marketId"`
	Label       string  `json:"label"`
	Probability float64 `json:"probability"`
	History     []Point `json:"history"`
}

// BoardItem is one tagged market or group with its current chances and recent history.
// A single market has one answer (its yes side); a group has one per answer.
type BoardItem struct {
	TargetType       string        `json:"targetType"`
	TargetID         int64         `json:"targetId"`
	Title            string        `json:"title"`
	YesLabel         string        `json:"yesLabel,omitempty"`
	NoLabel          string        `json:"noLabel,omitempty"`
	ClosesAt         time.Time     `json:"closesAt"`
	IsResolved       bool          `json:"isResolved"`
	ResolutionResult string        `json:"resolutionResult,omitempty"`
	Volume           int64         `json:"volume"`
	Traders          int           `json:"traders"`
	Answers          []BoardAnswer `json:"answers"`
}

// MarketDetails is the markets service call the board uses for probabilities.
type MarketDetails interface {
	GetMarketDetails(ctx context.Context, marketID int64) (*dmarkets.MarketOverview, error)
}

type Service struct {
	db      *gorm.DB
	markets MarketDetails
}

func NewService(db *gorm.DB, markets MarketDetails) *Service {
	return &Service{db: db, markets: markets}
}

// All lists every tag in use with how many markets carry it.
func (s *Service) All() ([]TagCount, error) {
	out := []TagCount{}
	err := s.db.Model(&models.StaffTag{}).Select("tag, COUNT(*) AS count").Group("tag").Order("tag").Scan(&out).Error
	return out, err
}

// ForTarget lists a market's or group's tags.
func (s *Service) ForTarget(targetType string, targetID int64) ([]string, error) {
	tags := []string{}
	err := s.db.Model(&models.StaffTag{}).Where("target_type = ? AND target_id = ?", targetType, targetID).Order("tag").Pluck("tag", &tags).Error
	return tags, err
}

// Set replaces a market's or group's tags.
func (s *Service) Set(targetType string, targetID int64, tags []string, by string) ([]string, error) {
	clean, err := Normalize(tags)
	if err != nil {
		return nil, err
	}
	if err := s.requireTarget(targetType, targetID); err != nil {
		return nil, err
	}
	err = s.db.Transaction(func(tx *gorm.DB) error {
		remove := tx.Where("target_type = ? AND target_id = ?", targetType, targetID)
		if len(clean) > 0 {
			remove = remove.Where("tag NOT IN ?", clean)
		}
		if err := remove.Delete(&models.StaffTag{}).Error; err != nil {
			return err
		}
		if len(clean) == 0 {
			return nil
		}
		rows := make([]models.StaffTag, len(clean))
		for i, t := range clean {
			rows[i] = models.StaffTag{TargetType: targetType, TargetID: targetID, Tag: t, CreatedBy: by}
		}
		return tx.Clauses(clause.OnConflict{DoNothing: true}).Create(&rows).Error
	})
	if err != nil {
		return nil, err
	}
	return clean, nil
}

// Normalize trims, lowercases, collapses spaces and de-duplicates tags, and validates them.
func Normalize(tags []string) ([]string, error) {
	seen := map[string]bool{}
	clean := []string{}
	for _, t := range tags {
		t = strings.ToLower(strings.Join(strings.Fields(t), " "))
		if t == "" || seen[t] {
			continue
		}
		if len([]rune(t)) > MaxTagLength {
			return nil, &InvalidTagError{Message: "Tags can be at most 40 characters."}
		}
		if !tagPattern.MatchString(t) {
			return nil, &InvalidTagError{Message: "Tags can contain letters, numbers, spaces, dots, dashes and underscores."}
		}
		seen[t] = true
		clean = append(clean, t)
	}
	if len(clean) > MaxTagsPerTarget {
		return nil, &InvalidTagError{Message: "A market can have at most 20 tags."}
	}
	return clean, nil
}

func (s *Service) requireTarget(targetType string, targetID int64) error {
	var model any
	switch targetType {
	case models.CommentTargetMarket:
		model = &models.Market{}
	case models.CommentTargetGroup:
		model = &models.MarketGroup{}
	default:
		return ErrNotFound
	}
	var count int64
	if err := s.db.Model(model).Where("id = ?", targetID).Count(&count).Error; err != nil {
		return err
	}
	if count == 0 {
		return ErrNotFound
	}
	return nil
}

// Board returns the markets and groups tagged with tag, oldest tagging first.
func (s *Service) Board(ctx context.Context, tag string) ([]BoardItem, error) {
	var rows []models.StaffTag
	if err := s.db.Where("tag = ?", strings.ToLower(strings.TrimSpace(tag))).Order("created_at, id").Find(&rows).Error; err != nil {
		return nil, err
	}
	items := make([]BoardItem, 0, len(rows))
	for _, r := range rows {
		var item *BoardItem
		var err error
		if r.TargetType == models.CommentTargetGroup {
			item, err = s.groupItem(ctx, r.TargetID)
		} else {
			item, err = s.marketItem(ctx, r.TargetID)
		}
		if errors.Is(err, ErrNotFound) {
			continue // deleted since it was tagged
		}
		if err != nil {
			return nil, err
		}
		items = append(items, *item)
	}
	return items, nil
}

func (s *Service) marketItem(ctx context.Context, id int64) (*BoardItem, error) {
	details, err := s.details(ctx, id)
	if err != nil {
		return nil, err
	}
	m := details.Market
	label := m.YesLabel
	if label == "" {
		label = "Yes"
	}
	return &BoardItem{
		TargetType: models.CommentTargetMarket, TargetID: id, Title: m.QuestionTitle, YesLabel: m.YesLabel, NoLabel: m.NoLabel,
		ClosesAt: m.ResolutionDateTime, IsResolved: m.ResolutionResult != "", ResolutionResult: m.ResolutionResult,
		Volume: details.TotalVolume, Traders: details.NumUsers,
		Answers: []BoardAnswer{answer(id, label, details)},
	}, nil
}

func (s *Service) groupItem(ctx context.Context, id int64) (*BoardItem, error) {
	var group models.MarketGroup
	if err := s.db.First(&group, id).Error; err != nil {
		if errors.Is(err, gorm.ErrRecordNotFound) {
			return nil, ErrNotFound
		}
		return nil, err
	}
	var members []models.MarketGroupMember
	if err := s.db.Where("group_id = ?", id).Order("display_order, id").Find(&members).Error; err != nil {
		return nil, err
	}
	item := &BoardItem{
		TargetType: models.CommentTargetGroup, TargetID: id, Title: group.QuestionTitle, ClosesAt: group.ResolutionDateTime,
		IsResolved: group.LifecycleStatus == dmarkets.MarketLifecycleResolved, Answers: []BoardAnswer{},
	}
	for _, m := range members {
		details, err := s.details(ctx, m.MarketID)
		if errors.Is(err, ErrNotFound) {
			continue
		}
		if err != nil {
			return nil, err
		}
		item.Volume += details.TotalVolume
		item.Traders += details.NumUsers // per answer; someone betting on two answers counts twice
		item.Answers = append(item.Answers, answer(m.MarketID, m.AnswerLabel, details))
	}
	return item, nil
}

func (s *Service) details(ctx context.Context, marketID int64) (*dmarkets.MarketOverview, error) {
	details, err := s.markets.GetMarketDetails(ctx, marketID)
	if errors.Is(err, dmarkets.ErrMarketNotFound) || (err == nil && (details == nil || details.Market == nil)) {
		return nil, ErrNotFound
	}
	return details, err
}

func answer(marketID int64, label string, details *dmarkets.MarketOverview) BoardAnswer {
	changes := details.ProbabilityChanges
	if len(changes) > HistoryPoints {
		changes = changes[len(changes)-HistoryPoints:]
	}
	history := make([]Point, len(changes))
	for i, c := range changes {
		history[i] = Point{T: c.Timestamp.UnixMilli(), P: c.Probability}
	}
	return BoardAnswer{MarketID: marketID, Label: label, Probability: details.LastProbability, History: history}
}
