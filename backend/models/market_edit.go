package models

import "time"

// MarketEdit records one direct edit of a market's or market group's title and description,
// so traders can see what changed after they bet. TargetType is CommentTargetMarket or CommentTargetGroup.
type MarketEdit struct {
	ID             int64     `json:"id" gorm:"primary_key"`
	TargetType     string    `json:"targetType" gorm:"not null;size:16;index:idx_market_edits_target,priority:1"`
	TargetID       int64     `json:"targetId" gorm:"not null;index:idx_market_edits_target,priority:2"`
	EditedBy       string    `json:"editedBy" gorm:"not null;size:64"`
	OldTitle       string    `json:"oldTitle" gorm:"type:text;not null"`
	NewTitle       string    `json:"newTitle" gorm:"type:text;not null"`
	OldDescription string    `json:"oldDescription" gorm:"type:text;not null"`
	NewDescription string    `json:"newDescription" gorm:"type:text;not null"`
	CreatedAt      time.Time `json:"createdAt"`
}
