using System.Text.Json;
using CherryPlayServer.Core.Entities;
using CherryPlayServer.Core.Enums;
using CherryPlayServer.Infrastructure.Data;
using CherryPlayServer.Infrastructure.Repositories;

namespace CherryPlayServer.Tests;

[TestFixture]
public class CrosstinentalWaltzAirwaysThemeTests
{
    [Test]
    public void ThemeIdentifier_RoundTripsThroughJsonAndStringMappings()
    {
        const string themeName = "crosstinental-waltz-airways";
        var themeId = PartyThemeId.CrosstinentalWaltzAirways;
        var json = JsonSerializer.Serialize(themeId);

        Assert.Multiple(() =>
        {
            Assert.That(json, Is.EqualTo($"\"{themeName}\""));
            Assert.That(JsonSerializer.Deserialize<PartyThemeId>(json), Is.EqualTo(themeId));
            Assert.That(PartyThemeIdExtensions.ParsePartyThemeId(themeName), Is.EqualTo(themeId));
            Assert.That(themeId.ToStringValue(), Is.EqualTo(themeName));
        });
    }

    [Test]
    public async Task SeedAsync_NewCatalog_AddsPrivateThemeAndBothThemePackageItems()
    {
        var themeRepository = new InMemoryThemeRepository();
        var packageRepository = new InMemoryThemePackageRepository();
        var seeder = new ThemeCatalogSeeder(themeRepository, packageRepository);

        await seeder.SeedAsync();

        var themes = await themeRepository.GetAllAsync();
        var package = (await packageRepository.GetAllWithItemsAsync())
            .Single(item => item.Code == "winter-cross-step-10");

        Assert.Multiple(() =>
        {
            Assert.That(themes.Single(theme => theme.ThemeId == "crosstinental-waltz-airways").Visibility, Is.EqualTo(ThemeVisibility.Private));
            Assert.That(package.ThemeIds, Does.Contain("winter-cross-step-10"));
            Assert.That(package.ThemeIds, Does.Contain("crosstinental-waltz-airways"));
        });
    }

    [Test]
    public async Task SeedAsync_ExistingCatalog_MakesThemePrivateAndPreservesExistingPackageItems()
    {
        var themeRepository = new InMemoryThemeRepository();
        await themeRepository.AddRangeAsync(
        [
            new Theme { ThemeId = "winter-cross-step-10", DisplayName = "Winter", Visibility = ThemeVisibility.Public },
            new Theme { ThemeId = "crosstinental-waltz-airways", DisplayName = "Crosstinental", Visibility = ThemeVisibility.Public },
        ]);

        var packageRepository = new InMemoryThemePackageRepository();
        await packageRepository.UpsertAsync(new ThemePackage
        {
            Code = "winter-cross-step-10",
            Name = "Existing package",
            IsActive = true,
            ThemeIds = ["winter-cross-step-10", "existing-theme"],
        });

        var seeder = new ThemeCatalogSeeder(themeRepository, packageRepository);
        await seeder.SeedAsync();
        await seeder.SeedAsync();

        var themes = await themeRepository.GetAllAsync();
        var package = (await packageRepository.GetAllWithItemsAsync())
            .Single(item => item.Code == "winter-cross-step-10");

        Assert.Multiple(() =>
        {
            Assert.That(themes.Single(theme => theme.ThemeId == "winter-cross-step-10").Visibility, Is.EqualTo(ThemeVisibility.Private));
            Assert.That(themes.Single(theme => theme.ThemeId == "crosstinental-waltz-airways").Visibility, Is.EqualTo(ThemeVisibility.Private));
            Assert.That(package.ThemeIds, Does.Contain("winter-cross-step-10"));
            Assert.That(package.ThemeIds, Does.Contain("crosstinental-waltz-airways"));
            Assert.That(package.ThemeIds, Does.Contain("existing-theme"));
            Assert.That(package.ThemeIds.Count(item => item == "crosstinental-waltz-airways"), Is.EqualTo(1));
        });
    }
}
