package users

import (
	"context"
	"errors"
	"fmt"
)

// OnboardedUserCreateRequest is a guest's self-chosen profile from the onboarding form.
type OnboardedUserCreateRequest struct {
	Username              string
	DisplayName           string
	PersonalEmoji         string
	Password              string
	InitialAccountBalance int64
}

// OnboardingFieldError says which onboarding field was rejected and why, for the form.
type OnboardingFieldError struct {
	Field   string
	Message string
}

func (e *OnboardingFieldError) Error() string { return e.Field + ": " + e.Message }

// CreateOnboardedUser creates a regular user from the onboarding form. Guests give no
// personal data: the email column, which must be unique, gets a placeholder on the
// reserved .invalid domain that can never belong to a real mailbox.
func (s *Service) CreateOnboardedUser(ctx context.Context, req OnboardedUserCreateRequest) (*User, error) {
	if err := validateUsername(req.Username); err != nil {
		return nil, err
	}
	displayName, err := s.onboardingField(req.DisplayName, "displayName", profileFieldSpecs["display_name"])
	if err != nil {
		return nil, err
	}
	emoji, err := s.onboardingField(req.PersonalEmoji, "personalEmoji", profileFieldSpecs["emoji"])
	if err != nil {
		return nil, err
	}
	password, err := s.sanitizeNewPassword(req.Password)
	if err != nil {
		// Drop the change-password framing ("new password does not meet ...") and keep the rule.
		if inner := errors.Unwrap(err); inner != nil {
			err = inner
		}
		return nil, &OnboardingFieldError{Field: "password", Message: err.Error()}
	}

	uniqueness, err := s.userUniquenessRepository()
	if err != nil {
		return nil, err
	}
	if exists, err := uniqueness.UsernameExists(ctx, req.Username); err != nil {
		return nil, err
	} else if exists {
		return nil, ErrUserAlreadyExists
	}
	if exists, err := uniqueness.DisplayNameExists(ctx, displayName); err != nil {
		return nil, err
	} else if exists {
		return nil, ErrDisplayNameTaken
	}
	apiKey, err := uniqueAPIKey(ctx, uniqueness)
	if err != nil {
		return nil, err
	}
	passwordHash, err := hashPassword(password)
	if err != nil {
		return nil, fmt.Errorf("failed to hash password: %w", err)
	}

	user := &User{
		Username:              req.Username,
		DisplayName:           displayName,
		Email:                 req.Username + "@guests.invalid",
		APIKey:                apiKey,
		PasswordHash:          passwordHash,
		UserType:              string(UserTypeRegular),
		ModeratorStatus:       ModeratorStatusNone,
		InitialAccountBalance: req.InitialAccountBalance,
		AccountBalance:        req.InitialAccountBalance,
		PersonalEmoji:         emoji,
		MustChangePassword:    false,
	}
	writer, err := s.userWriter()
	if err != nil {
		return nil, err
	}
	// The unique username index settles two simultaneous claims of the same card.
	if err := writer.Create(ctx, user); err != nil {
		if exists, checkErr := uniqueness.UsernameExists(ctx, req.Username); checkErr == nil && exists {
			return nil, ErrUserAlreadyExists
		}
		return nil, err
	}
	return user, nil
}

func (s *Service) onboardingField(value, field string, spec profileFieldSpec) (string, error) {
	if err := spec.validate(value); err != nil {
		return "", &OnboardingFieldError{Field: field, Message: err.Error()}
	}
	sanitized, err := spec.sanitize(s, value)
	if err != nil {
		return "", &OnboardingFieldError{Field: field, Message: err.Error()}
	}
	return sanitized, nil
}
