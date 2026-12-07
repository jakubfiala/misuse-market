package migrations

import (
	"socialpredict/migration"
	"socialpredict/models"

	"gorm.io/gorm"
)

// MigrateAddOnboardingCodes creates the guest card onboarding code table.
func MigrateAddOnboardingCodes(db *gorm.DB) error {
	return db.AutoMigrate(&models.OnboardingCode{})
}

func init() {
	migration.Register("20261207150000", func(db *gorm.DB) error {
		return MigrateAddOnboardingCodes(db)
	})
}
