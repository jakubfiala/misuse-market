package models

import "time"

// StaffTag is a free-form tag moderators and admins put on a market or market group to
// gather markets (e.g. for a live board). Only staff can see them. Tags are stored lowercase.
type StaffTag struct {
	ID         int64     `json:"id" gorm:"primary_key"`
	TargetType string    `json:"targetType" gorm:"not null;size:16;uniqueIndex:uniq_staff_tag,priority:1"`
	TargetID   int64     `json:"targetId" gorm:"not null;uniqueIndex:uniq_staff_tag,priority:2"`
	Tag        string    `json:"tag" gorm:"not null;size:40;uniqueIndex:uniq_staff_tag,priority:3;index"`
	CreatedBy  string    `json:"createdBy" gorm:"size:64"`
	CreatedAt  time.Time `json:"createdAt"`
}
