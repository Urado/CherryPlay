using System.Text.Json.Serialization;

namespace CherryPlayServer.Core.Enums;

[JsonConverter(typeof(JsonStringEnumConverter))]
public enum PartyThemeId
{
    [JsonStringEnumMemberName("cyberpunk")]
    Cyberpunk,

    [JsonStringEnumMemberName("sakura")]
    Sakura,

    [JsonStringEnumMemberName("art-deco")]
    ArtDeco,

    [JsonStringEnumMemberName("basic")]
    Basic,

    [JsonStringEnumMemberName("spring-cross-step")]
    SpringCrossStep,

    [JsonStringEnumMemberName("winter-cross-step-10")]
    WinterCrossStep,

    [JsonStringEnumMemberName("crosstinental-waltz-airways")]
    CrosstinentalWaltzAirways
}
