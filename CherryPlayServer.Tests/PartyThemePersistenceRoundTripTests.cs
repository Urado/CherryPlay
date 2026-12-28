using System.Reflection;
using System.Text.Json;
using System.Text.Json.Serialization;
using CherryPlayServer.Core.Entities;
using CherryPlayServer.Core.Enums;
using CherryPlayServer.Infrastructure.Persistence.Mappings;

namespace CherryPlayServer.Tests;

[TestFixture]
public class PartyThemePersistenceRoundTripTests
{
    [Test]
    public void EveryPartyThemeIdentifierMatchesItsJsonNameAndParserMapping()
    {
        foreach (var themeId in Enum.GetValues<PartyThemeId>())
        {
            var memberName = typeof(PartyThemeId)
                .GetMember(themeId.ToString())
                .Single()
                .GetCustomAttribute<JsonStringEnumMemberNameAttribute>()?
                .Name;

            Assert.That(memberName, Is.Not.Null.And.Not.Empty, $"{themeId} must define a JSON enum name");
            Assert.That(themeId.ToStringValue(), Is.EqualTo(memberName), $"{themeId} ToStringValue must match its JSON enum name");
            Assert.That(PartyThemeIdExtensions.ParsePartyThemeId(memberName), Is.EqualTo(themeId), $"{themeId} must parse from its JSON enum name");

            var json = JsonSerializer.Serialize(themeId);
            Assert.That(json, Is.EqualTo($"\"{memberName}\""), $"{themeId} must serialize to its JSON enum name");
            Assert.That(JsonSerializer.Deserialize<PartyThemeId>(json), Is.EqualTo(themeId));

            var party = new Party
            {
                Id = Guid.NewGuid(),
                OrganizerId = Guid.NewGuid(),
                Name = "Theme persistence",
                ShortCode = "THEME1",
                PartyThemeId = themeId,
                CreatedAt = DateTime.UtcNow,
            };
            var efParty = party.ToEf();
            var restoredParty = efParty.ToDomain();

            Assert.That(efParty.PartyThemeId, Is.EqualTo(memberName), $"{themeId} must persist using its JSON enum name");
            Assert.That(restoredParty.PartyThemeId, Is.EqualTo(themeId), $"{themeId} must round-trip through EF mapping");
        }
    }

    [TestCase(PartyThemeId.Cyberpunk, "cyberpunk")]
    [TestCase(PartyThemeId.Sakura, "sakura")]
    [TestCase(PartyThemeId.ArtDeco, "art-deco")]
    [TestCase(PartyThemeId.Basic, "basic")]
    [TestCase(PartyThemeId.SpringCrossStep, "spring-cross-step")]
    [TestCase(PartyThemeId.WinterCrossStep, "winter-cross-step-10")]
    public void PartyThemeIdentifierRoundTripsThroughJsonAndEfMapping(PartyThemeId themeId, string themeValue)
    {
        var json = JsonSerializer.Serialize(themeId);
        var party = new Party
        {
            Id = Guid.NewGuid(),
            OrganizerId = Guid.NewGuid(),
            Name = "Theme persistence",
            ShortCode = "THEME1",
            PartyThemeId = themeId,
            CustomizationSettings = new Dictionary<string, object>
            {
                ["backgroundImageUrl"] = "/images/winter-background.png",
            },
            CreatedAt = DateTime.UtcNow,
        };

        var efParty = party.ToEf();
        var restoredParty = efParty.ToDomain();

        Assert.Multiple(() =>
        {
            Assert.That(PartyThemeIdExtensions.ParsePartyThemeId(themeValue), Is.EqualTo(themeId));
            Assert.That(themeId.ToStringValue(), Is.EqualTo(themeValue));
            Assert.That(JsonSerializer.Deserialize<PartyThemeId>(json), Is.EqualTo(themeId));
            Assert.That(json, Is.EqualTo($"\"{themeValue}\""));
            Assert.That(efParty.PartyThemeId, Is.EqualTo(themeValue));
            Assert.That(restoredParty.PartyThemeId, Is.EqualTo(themeId));
            Assert.That(restoredParty.CustomizationSettings?["backgroundImageUrl"], Is.EqualTo("/images/winter-background.png"));
        });
    }
}
