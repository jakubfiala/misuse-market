package migrations

import (
	"socialpredict/migration"
	"socialpredict/models"

	"gorm.io/gorm"
)

// MigrateAddStaffTags creates the moderators' free-form market tags table.
func MigrateAddStaffTags(db *gorm.DB) error {
	return db.AutoMigrate(&models.StaffTag{})
}

func init() {
	migration.Register("20261209120000", func(db *gorm.DB) error {
		return MigrateAddStaffTags(db)
	})
}
