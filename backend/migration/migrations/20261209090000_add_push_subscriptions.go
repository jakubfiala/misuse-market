package migrations

import (
	"socialpredict/migration"
	"socialpredict/models"

	"gorm.io/gorm"
)

// MigrateAddPushSubscriptions creates the Web Push subscription and VAPID key tables.
func MigrateAddPushSubscriptions(db *gorm.DB) error {
	return db.AutoMigrate(&models.PushSubscription{}, &models.WebPushKeys{})
}

func init() {
	migration.Register("20261209090000", func(db *gorm.DB) error {
		return MigrateAddPushSubscriptions(db)
	})
}
