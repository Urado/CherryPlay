using CherryPlayServer.Core.Entities;
using CherryPlayServer.Core.Enums;
using CherryPlayServer.Core.Interfaces;

namespace CherryPlayServer.Infrastructure.Data;

public sealed class ThemeCatalogSeeder(
    IThemeRepository themeRepository,
    IThemePackageRepository themePackageRepository) : IThemeCatalogSeeder
{
    public async Task SeedAsync(CancellationToken cancellationToken = default)
    {
        cancellationToken.ThrowIfCancellationRequested();
        var existingThemes = await themeRepository.GetAllAsync();
        var existingPackages = await themePackageRepository.GetAllWithItemsAsync();
        var themeMap = new Dictionary<string, string>
        {
            ["basic"] = "Базовый",
            ["cyberpunk"] = "Cyberpunk",
            ["sakura"] = "Sakura",
            ["art-deco"] = "Art Deco",
            ["spring-cross-step"] = "Весенний кросс-степ",
            ["winter-cross-step-10"] = "Юбилейный зимний фестиваль кросс-степа",
            ["crosstinental-waltz-airways"] = "Crosstinental Waltz Airways",
        };
        var missingThemes = themeMap
            .Where(x => existingThemes.All(theme => theme.ThemeId != x.Key))
            .Select(x => new Theme
            {
                ThemeId = x.Key,
                DisplayName = x.Value,
                Visibility = x.Key is "winter-cross-step-10" or "crosstinental-waltz-airways"
                    ? ThemeVisibility.Private
                    : ThemeVisibility.Public
            })
            .ToArray();
        if (missingThemes.Length > 0)
        {
            await themeRepository.AddRangeAsync(missingThemes);
        }

        foreach (var themeId in new[] { "winter-cross-step-10", "crosstinental-waltz-airways" })
        {
            var existingPrivateTheme = existingThemes.FirstOrDefault(theme => theme.ThemeId == themeId);
            if (existingPrivateTheme is not null && existingPrivateTheme.Visibility != ThemeVisibility.Private)
            {
                existingPrivateTheme.Visibility = ThemeVisibility.Private;
                await themeRepository.UpdateAsync(existingPrivateTheme);
            }
        }

        await EnsurePackageAsync(existingPackages, new ThemePackage
        {
            Code = "free",
            Name = "Бесплатный",
            IsAutoGranted = true,
            IsActive = true,
            ThemeIds = ["basic"]
        });
        await EnsurePackageAsync(existingPackages, new ThemePackage
        {
            Code = "extended",
            Name = "Расширенный",
            IsAutoGranted = false,
            IsActive = true,
            ThemeIds = ["cyberpunk", "sakura", "art-deco"]
        });
        await EnsurePackageAsync(existingPackages, new ThemePackage
        {
            Code = "spring-cross-step",
            Name = "Весенний кросс-степ",
            IsAutoGranted = false,
            IsActive = true,
            ThemeIds = ["spring-cross-step"]
        });
        await EnsurePackageAsync(existingPackages, new ThemePackage
        {
            Code = "winter-cross-step-10",
            Name = "Зимний фестиваль кросс-степа и Crosstinental Waltz Airways",
            IsAutoGranted = false,
            IsActive = true,
            ThemeIds = ["winter-cross-step-10", "crosstinental-waltz-airways"]
        });
    }

    private async Task EnsurePackageAsync(List<ThemePackage> existingPackages, ThemePackage canonicalPackage)
    {
        var existing = existingPackages.FirstOrDefault(package =>
            string.Equals(package.Code, canonicalPackage.Code, StringComparison.Ordinal));
        if (existing is null)
        {
            await themePackageRepository.UpsertAsync(canonicalPackage);
            return;
        }

        var mergedThemeIds = existing.ThemeIds
            .Concat(canonicalPackage.ThemeIds)
            .Distinct(StringComparer.Ordinal)
            .ToList();
        if (mergedThemeIds.Count == existing.ThemeIds.Count)
        {
            return;
        }

        existing.ThemeIds = mergedThemeIds;
        await themePackageRepository.UpsertAsync(existing);
    }
}
