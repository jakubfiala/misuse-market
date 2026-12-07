package migrations

import (
	"socialpredict/migration"
	"socialpredict/models"

	"gorm.io/gorm"
)

// MigrateAddMarketComments creates the market comment and comment vote tables.
func MigrateAddMarketComments(db *gorm.DB) error {
	return db.AutoMigrate(&models.MarketComment{}, &models.MarketCommentVote{})
}

func init() {
	migration.Register("20261207090000", func(db *gorm.DB) error {
		return MigrateAddMarketComments(db)
	})
}
