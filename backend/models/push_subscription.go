package models

import "time"

// PushSubscription is one browser's Web Push subscription. A browser has one endpoint,
// so the endpoint is unique and moves to whoever subscribed last on that browser.
type PushSubscription struct {
	ID        int64     `json:"id" gorm:"primary_key"`
	Username  string    `json:"username" gorm:"not null;size:64;index"`
	Endpoint  string    `json:"endpoint" gorm:"not null;size:2048;uniqueIndex"`
	P256dh    string    `json:"p256dh" gorm:"not null;size:256"`
	Auth      string    `json:"auth" gorm:"not null;size:64"`
	CreatedAt time.Time `json:"createdAt"`
}

// WebPushKeys is the server's VAPID key pair, generated on first use and kept in a single row
// so it survives restarts (browsers' subscriptions are bound to the public key).
type WebPushKeys struct {
	ID         int64  `gorm:"primary_key"`
	PublicKey  string `gorm:"not null"`
	PrivateKey string `gorm:"not null"`
}
