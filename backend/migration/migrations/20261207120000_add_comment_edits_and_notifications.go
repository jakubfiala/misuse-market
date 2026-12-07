package migrations

import (
	"socialpredict/migration"
	"socialpredict/models"

	"gorm.io/gorm"
)

// MigrateAddCommentEditsAndNotifications adds comment edit/delete columns and the notifications table.
func MigrateAddCommentEditsAndNotifications(db *gorm.DB) error {
	return db.AutoMigrate(&models.MarketComment{}, &models.Notification{})
}

func init() {
	migration.Register("20261207120000", func(db *gorm.DB) error {
		return MigrateAddCommentEditsAndNotifications(db)
	})
}
