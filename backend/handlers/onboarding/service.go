// Package onboarding turns printed guest cards (QR codes with a secret code) into accounts.
package onboarding

import (
	"context"
	"crypto/rand"
	"crypto/sha256"
	"encoding/base32"
	"encoding/hex"
	"errors"
	"fmt"
	"strings"

	dusers "socialpredict/internal/domain/users"
	"socialpredict/models"

	"gorm.io/gorm"
)

const (
	MaxCardsPerBatch = 2000
	// GuestStartingBalance is what every guest account starts with, regardless of
	// the economics config used for other users.
	GuestStartingBalance int64 = 100
	usernamePrefix             = "guest"
	codeBytes                  = 16 // 128 random bits: guessing a valid code is infeasible
)

var (
	ErrInvalidCode    = errors.New("unknown onboarding code")
	ErrAlreadyClaimed = errors.New("onboarding code already claimed")
	ErrInvalidCount   = fmt.Errorf("count must be between 1 and %d", MaxCardsPerBatch)
)

// Card is one generated guest card. The code is returned only once, at generation.
type Card struct {
	Username string `json:"username"`
	Code     string `json:"code"`
}

type UserCreator interface {
	CreateOnboardedUser(ctx context.Context, req dusers.OnboardedUserCreateRequest) (*dusers.User, error)
	CheckDisplayName(ctx context.Context, displayName string) (bool, error)
}

type Service struct {
	db    *gorm.DB
	users UserCreator
}

func NewService(db *gorm.DB, users UserCreator) *Service {
	return &Service{db: db, users: users}
}

// Generate creates count new cards with usernames guest0001, guest0002, ... continuing
// after any earlier batches and skipping usernames that are already taken.
func (s *Service) Generate(count int) ([]Card, error) {
	if count < 1 || count > MaxCardsPerBatch {
		return nil, ErrInvalidCount
	}
	taken := map[string]bool{}
	for _, model := range []any{&models.OnboardingCode{}, &models.User{}} {
		var names []string
		if err := s.db.Model(model).Where("username LIKE ?", usernamePrefix+"%").Pluck("username", &names).Error; err != nil {
			return nil, err
		}
		for _, n := range names {
			taken[n] = true
		}
	}

	cards := make([]Card, 0, count)
	rows := make([]models.OnboardingCode, 0, count)
	for n := 1; len(cards) < count; n++ {
		username := fmt.Sprintf("%s%04d", usernamePrefix, n)
		if taken[username] {
			continue
		}
		code, err := newCode()
		if err != nil {
			return nil, err
		}
		cards = append(cards, Card{Username: username, Code: code})
		rows = append(rows, models.OnboardingCode{CodeHash: hashCode(code), Username: username})
	}
	if err := s.db.CreateInBatches(rows, 500).Error; err != nil {
		return nil, err
	}
	return cards, nil
}

// Status reports which username a card belongs to and whether it has been claimed.
func (s *Service) Status(code string) (username string, claimed bool, err error) {
	row, err := s.find(code)
	if err != nil {
		return "", false, err
	}
	var count int64
	if err := s.db.Model(&models.User{}).Where("username = ?", row.Username).Count(&count).Error; err != nil {
		return "", false, err
	}
	return row.Username, count > 0, nil
}

// NicknameAvailable reports whether a nickname is valid and not taken (ignoring case), for the
// onboarding form's live check. Claim checks again, so this is only a convenience.
func (s *Service) NicknameAvailable(ctx context.Context, nickname string) (bool, error) {
	return s.users.CheckDisplayName(ctx, nickname)
}

// Claim creates the card's account with the guest's chosen profile.
func (s *Service) Claim(ctx context.Context, code, displayName, emoji, password string) (*dusers.User, error) {
	row, err := s.find(code)
	if err != nil {
		return nil, err
	}
	user, err := s.users.CreateOnboardedUser(ctx, dusers.OnboardedUserCreateRequest{
		Username:              row.Username,
		DisplayName:           displayName,
		PersonalEmoji:         emoji,
		Password:              password,
		InitialAccountBalance: GuestStartingBalance,
	})
	if errors.Is(err, dusers.ErrUserAlreadyExists) {
		return nil, ErrAlreadyClaimed
	}
	return user, err
}

func (s *Service) find(code string) (*models.OnboardingCode, error) {
	code = normalizeCode(code)
	if code == "" {
		return nil, ErrInvalidCode
	}
	var row models.OnboardingCode
	err := s.db.Where("code_hash = ?", hashCode(code)).First(&row).Error
	if errors.Is(err, gorm.ErrRecordNotFound) {
		return nil, ErrInvalidCode
	}
	if err != nil {
		return nil, err
	}
	return &row, nil
}

var codeEncoding = base32.StdEncoding.WithPadding(base32.NoPadding)

func newCode() (string, error) {
	buf := make([]byte, codeBytes)
	if _, err := rand.Read(buf); err != nil {
		return "", err
	}
	return strings.ToLower(codeEncoding.EncodeToString(buf)), nil
}

// normalizeCode tolerates codes typed by hand from a card: case and surrounding space.
func normalizeCode(code string) string {
	return strings.ToLower(strings.TrimSpace(code))
}

func hashCode(code string) string {
	sum := sha256.Sum256([]byte(code))
	return hex.EncodeToString(sum[:])
}
