using CherryPlayServer.Infrastructure.Persistence;
using CherryPlayServer.Infrastructure.Persistence.Entities;
using Microsoft.EntityFrameworkCore;

namespace CherryPlayServer.Tests;

[TestFixture]
public class PartyGroupDisplayDepthEfConfigurationTests
{
    [Test]
    public void PartyDoesNotPersistGroupDisplayDepth()
    {
        var options = new DbContextOptionsBuilder<AppDbContext>()
            .UseNpgsql("Host=localhost;Database=metadata;Username=test;Password=test")
            .Options;
        using var context = new AppDbContext(options);
        var property = context.Model.FindEntityType(typeof(PartyEf))!
            .FindProperty("GroupDisplayDepth");

        Assert.That(property, Is.Null);
    }
}
