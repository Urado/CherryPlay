using CherryPlayServer.Infrastructure.Persistence;
using Microsoft.EntityFrameworkCore.Infrastructure;
using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace CherryPlayServer.Migrations
{
    [DbContext(typeof(AppDbContext))]
    [Migration("20261028120000_RenameWinterCrossStepTheme")]
    public partial class RenameWinterCrossStepTheme : Migration
    {
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.Sql(
                "INSERT INTO themes (theme_id, display_name, description, visibility) SELECT 'winter-cross-step-10', display_name, description, visibility FROM themes WHERE theme_id = 'winter-cross-step' ON CONFLICT (theme_id) DO NOTHING; " +
                "UPDATE theme_package_items SET theme_id = 'winter-cross-step-10' WHERE theme_id = 'winter-cross-step'; " +
                "UPDATE parties SET party_theme_id = 'winter-cross-step-10' WHERE party_theme_id = 'winter-cross-step'; " +
                "UPDATE organizers SET default_party_theme_id = 'winter-cross-step-10' WHERE default_party_theme_id = 'winter-cross-step'; " +
                "DELETE FROM themes WHERE theme_id = 'winter-cross-step'; " +
                "UPDATE theme_packages SET code = 'winter-cross-step-10' WHERE code = 'winter-cross-step' AND NOT EXISTS (SELECT 1 FROM theme_packages WHERE code = 'winter-cross-step-10');");
        }

        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.Sql(
                "INSERT INTO themes (theme_id, display_name, description, visibility) SELECT 'winter-cross-step', display_name, description, visibility FROM themes WHERE theme_id = 'winter-cross-step-10' ON CONFLICT (theme_id) DO NOTHING; " +
                "UPDATE theme_package_items SET theme_id = 'winter-cross-step' WHERE theme_id = 'winter-cross-step-10'; " +
                "UPDATE parties SET party_theme_id = 'winter-cross-step' WHERE party_theme_id = 'winter-cross-step-10'; " +
                "UPDATE organizers SET default_party_theme_id = 'winter-cross-step' WHERE default_party_theme_id = 'winter-cross-step-10'; " +
                "DELETE FROM themes WHERE theme_id = 'winter-cross-step-10'; " +
                "UPDATE theme_packages SET code = 'winter-cross-step' WHERE code = 'winter-cross-step-10' AND NOT EXISTS (SELECT 1 FROM theme_packages WHERE code = 'winter-cross-step');");
        }
    }
}
