// Package marketedits lets a market's creator, when an active moderator, correct its title
// and description in place (typos and the like), keeping a public history of every change.
package marketedits

import (
	"errors"
	"strings"

	dmarkets "socialpredict/internal/domain/markets"
	dusers "socialpredict/internal/domain/users"
	"socialpredict/models"
	"socialpredict/security"

	"gorm.io/gorm"
)

var (
	ErrNotFound  = errors.New("market not found")
	ErrForbidden = errors.New("only the market's creator, as an active moderator, can edit it")
	ErrResolved  = errors.New("resolved markets can't be edited")
	// A grouped market's answer markets take their text from the group; edit the group instead.
	ErrInGroup = errors.New("edit the market group instead")
)

// InvalidInputError carries the validation message for the form.
type InvalidInputError struct{ Message string }

func (e *InvalidInputError) Error() string { return e.Message }

// Text is a market's editable text.
type Text struct {
	QuestionTitle string `json:"questionTitle"`
	Description   string `json:"description"`
}

// The same rules market creation applies (security.MarketInput), without the end time.
type editInput struct {
	Title       string `validate:"required,min=1,max=160,safe_string"`
	Description string `validate:"max=2000,safe_string"`
}

type Service struct {
	db       *gorm.DB
	security *security.SecurityService
}

func NewService(db *gorm.DB, securityService *security.SecurityService) *Service {
	return &Service{db: db, security: securityService}
}

// EditMarket changes a standalone market's title and description.
func (s *Service) EditMarket(editor string, marketID int64, title, description string) (*Text, error) {
	text, err := s.sanitize(title, description)
	if err != nil {
		return nil, err
	}
	var market models.Market
	if err := s.db.First(&market, marketID).Error; err != nil {
		return nil, notFound(err)
	}
	if err := s.requireCreatorModerator(editor, market.CreatorUsername); err != nil {
		return nil, err
	}
	if market.IsResolved {
		return nil, ErrResolved
	}
	var grouped int64
	if err := s.db.Model(&models.MarketGroupMember{}).Where("market_id = ?", marketID).Count(&grouped).Error; err != nil {
		return nil, err
	}
	if grouped > 0 {
		return nil, ErrInGroup
	}
	if market.QuestionTitle == text.QuestionTitle && market.Description == text.Description {
		return text, nil
	}
	// Recorded before updating: GORM writes the new values back into the struct.
	edit := models.MarketEdit{
		TargetType: models.CommentTargetMarket, TargetID: marketID, EditedBy: editor,
		OldTitle: market.QuestionTitle, NewTitle: text.QuestionTitle, OldDescription: market.Description, NewDescription: text.Description,
	}
	err = s.db.Transaction(func(tx *gorm.DB) error {
		if err := tx.Model(&market).Updates(map[string]any{"question_title": text.QuestionTitle, "description": text.Description}).Error; err != nil {
			return err
		}
		return tx.Create(&edit).Error
	})
	if err != nil {
		return nil, err
	}
	return text, nil
}

// EditGroup changes a market group's title and description, and regenerates its answer
// markets' text from them the way creation does. It returns the answer market ids.
func (s *Service) EditGroup(editor string, groupID int64, title, description string) (*Text, []int64, error) {
	text, err := s.sanitize(title, description)
	if err != nil {
		return nil, nil, err
	}
	var group models.MarketGroup
	if err := s.db.First(&group, groupID).Error; err != nil {
		return nil, nil, notFound(err)
	}
	if err := s.requireCreatorModerator(editor, group.CreatorUsername); err != nil {
		return nil, nil, err
	}
	if group.LifecycleStatus == dmarkets.MarketLifecycleResolved {
		return nil, nil, ErrResolved
	}
	var members []models.MarketGroupMember
	if err := s.db.Where("group_id = ?", groupID).Find(&members).Error; err != nil {
		return nil, nil, err
	}
	ids := make([]int64, len(members))
	for i, m := range members {
		ids[i] = m.MarketID
	}
	if group.QuestionTitle == text.QuestionTitle && group.Description == text.Description {
		return text, ids, nil
	}
	edit := models.MarketEdit{
		TargetType: models.CommentTargetGroup, TargetID: groupID, EditedBy: editor,
		OldTitle: group.QuestionTitle, NewTitle: text.QuestionTitle, OldDescription: group.Description, NewDescription: text.Description,
	}
	err = s.db.Transaction(func(tx *gorm.DB) error {
		if err := tx.Model(&group).Updates(map[string]any{"question_title": text.QuestionTitle, "description": text.Description}).Error; err != nil {
			return err
		}
		for _, m := range members {
			childTitle, childDescription := dmarkets.MarketGroupChildText(text.QuestionTitle, text.Description, m.AnswerLabel)
			if err := tx.Model(&models.Market{}).Where("id = ?", m.MarketID).
				Updates(map[string]any{"question_title": childTitle, "description": childDescription}).Error; err != nil {
				return err
			}
		}
		return tx.Create(&edit).Error
	})
	if err != nil {
		return nil, nil, err
	}
	return text, ids, nil
}

// History lists a market's or group's edits, newest first.
func (s *Service) History(targetType string, targetID int64) ([]models.MarketEdit, error) {
	var edits []models.MarketEdit
	err := s.db.Where("target_type = ? AND target_id = ?", targetType, targetID).Order("created_at DESC, id DESC").Find(&edits).Error
	return edits, err
}

func (s *Service) sanitize(title, description string) (*Text, error) {
	title, description = strings.TrimSpace(title), strings.TrimSpace(description)
	if err := s.security.Validator.ValidateStruct(editInput{Title: title, Description: description}); err != nil {
		return nil, &InvalidInputError{Message: err.Error()}
	}
	cleanTitle, err := s.security.Sanitizer.SanitizeMarketTitle(title)
	if err != nil {
		return nil, &InvalidInputError{Message: err.Error()}
	}
	cleanDescription, err := s.security.Sanitizer.SanitizeDescription(description)
	if err != nil {
		return nil, &InvalidInputError{Message: err.Error()}
	}
	return &Text{QuestionTitle: cleanTitle, Description: cleanDescription}, nil
}

func (s *Service) requireCreatorModerator(editor, creator string) error {
	if editor == "" || editor != creator {
		return ErrForbidden
	}
	var user models.User
	if err := s.db.Select("user_type", "moderator_status").Where("username = ?", editor).First(&user).Error; err != nil {
		return ErrForbidden
	}
	if dusers.NormalizeUserType(user.UserType) != dusers.UserTypeModerator ||
		dusers.NormalizeModeratorStatus(user.UserType, user.ModeratorStatus) != dusers.ModeratorStatusActive {
		return ErrForbidden
	}
	return nil
}

func notFound(err error) error {
	if errors.Is(err, gorm.ErrRecordNotFound) {
		return ErrNotFound
	}
	return err
}
