package models

import "time"

// OnboardingCode is one printed guest card. Only a hash of the code is stored, so a
// database leak does not expose unclaimed cards. The card is claimed once a user
// with Username exists.
type OnboardingCode struct {
	ID        int64     `json:"id" gorm:"primary_key"`
	CodeHash  string    `json:"-" gorm:"not null;size:64;uniqueIndex"`
	Username  string    `json:"username" gorm:"not null;size:64;uniqueIndex"`
	CreatedAt time.Time `json:"createdAt"`
}
