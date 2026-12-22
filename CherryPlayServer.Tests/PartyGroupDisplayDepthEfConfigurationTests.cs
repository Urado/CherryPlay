using CherryPlayServer.Infrastructure.Persistence;
using CherryPlayServer.Infrastructure.Persistence.Entities;
using Microsoft.EntityFrameworkCore;

namespace CherryPlayServer.Tests;

[TestFixture]
public class PartyGroupDisplayDepthEfConfigurationTests
{
    [Test]
    public void GroupDisplayDepthUsesNegativeSentinelAndDatabaseDefault()
    {
        var options = new DbContextOptionsBuilder<AppDbContext>()
            .UseNpgsql("Host=localhost;Database=metadata;Username=test;Password=test")
            .Options;
        using var context = new AppDbContext(options);
        var property = context.Model.FindEntityType(typeof(PartyEf))!
            .FindProperty(nameof(PartyEf.GroupDisplayDepth))!;

        Assert.That(property.Sentinel, Is.EqualTo(-1));
        Assert.That(property.GetDefaultValue(), Is.EqualTo(3));
    }
}
