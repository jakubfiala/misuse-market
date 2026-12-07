package models

import "time"

// Notification kinds.
const (
	NotificationCommentReply   = "comment_reply"
	NotificationMarketResolved = "market_resolved"
)

// Notification is an in-app notification for one recipient. What it points at
// (actor, page, comment) is stored as references and resolved when listed.
type Notification struct {
	ID            int64      `json:"id" gorm:"primary_key"`
	Username      string     `json:"username" gorm:"not null;size:64;index:idx_notifications_recipient,priority:1"`
	Kind          string     `json:"kind" gorm:"not null;size:32"`
	ActorUsername string     `json:"actorUsername" gorm:"size:64"`
	TargetType    string     `json:"targetType" gorm:"size:16"`
	TargetID      int64      `json:"targetId"`
	CommentID     int64      `json:"commentId" gorm:"index"`
	ReadAt        *time.Time `json:"readAt,omitempty" gorm:"index:idx_notifications_recipient,priority:2"`
	CreatedAt     time.Time  `json:"createdAt" gorm:"index"`
}
