package migrations

import (
	"socialpredict/migration"
	"socialpredict/models"

	"gorm.io/gorm"
)

// MigrateAddUserIsBot adds the hidden flag that marks automated (bot) accounts.
func MigrateAddUserIsBot(db *gorm.DB) error {
	m := db.Migrator()
	if m.HasColumn(&models.User{}, "IsBot") {
		return nil
	}
	return m.AddColumn(&models.User{}, "IsBot")
}

func init() {
	migration.Register("20261211090000", func(db *gorm.DB) error {
		return MigrateAddUserIsBot(db)
	})
}
