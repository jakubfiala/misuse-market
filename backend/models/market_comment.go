package models

import "time"

// Comment target types: a standalone market page or a grouped (multiple-choice) market page.
const (
	CommentTargetMarket = "market"
	CommentTargetGroup  = "group"
)

// MarketComment is a user comment on a market or market group page. Replies set ParentID.
type MarketComment struct {
	ID         int64      `json:"id" gorm:"primary_key"`
	TargetType string     `json:"targetType" gorm:"not null;size:16;index:idx_market_comments_target,priority:1"`
	TargetID   int64      `json:"targetId" gorm:"not null;index:idx_market_comments_target,priority:2"`
	ParentID   *int64     `json:"parentId,omitempty" gorm:"index"`
	Username   string     `json:"username" gorm:"not null;size:64;index"`
	Body       string     `json:"body" gorm:"type:text;not null"`
	Hidden     bool       `json:"hidden" gorm:"not null;default:false;index"`
	HiddenBy   string     `json:"hiddenBy,omitempty" gorm:"size:64"`
	HiddenAt   *time.Time `json:"hiddenAt,omitempty"`
	Deleted    bool       `json:"deleted" gorm:"not null;default:false"`
	EditedAt   *time.Time `json:"editedAt,omitempty"`
	CreatedAt  time.Time  `json:"createdAt" gorm:"index"`
	UpdatedAt  time.Time  `json:"updatedAt"`
}

// MarketCommentVote is one user's up (+1) or down (-1) vote on a comment.
type MarketCommentVote struct {
	CommentID int64     `json:"commentId" gorm:"primaryKey;autoIncrement:false"`
	Username  string    `json:"username" gorm:"primaryKey;size:64"`
	Value     int       `json:"value" gorm:"not null"`
	CreatedAt time.Time `json:"createdAt"`
	UpdatedAt time.Time `json:"updatedAt"`
}
