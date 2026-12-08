package migrations

import (
	"socialpredict/migration"
	"socialpredict/models"

	"gorm.io/gorm"
)

// MigrateAddMarketEdits creates the audit table for direct market title/description edits.
func MigrateAddMarketEdits(db *gorm.DB) error {
	return db.AutoMigrate(&models.MarketEdit{})
}

func init() {
	migration.Register("20261208090000", func(db *gorm.DB) error {
		return MigrateAddMarketEdits(db)
	})
}
