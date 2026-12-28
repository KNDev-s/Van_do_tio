using Microsoft.EntityFrameworkCore;
using VanEscolar.Api.Data;
using VanEscolar.Api.Infrastructure;
namespace VanEscolar.Api.Features;
public sealed record SettingsInput(string? PixKey);
public static class SettingsEndpoints {
  public static void MapSettingsFeatures(this WebApplication app) {
    var g = app.MapGroup("/api/v1/settings").RequireAuthorization();
    g.MapGet("", async (HttpContext h, VanDb db) => {
      var a = await Access.Resolve(h, db); if (a is null) return Access.Denied();
      return Results.Ok(new { pixKey = await db.Tenants.Where(x => x.Id == a.TenantId).Select(x => x.PixKey).SingleAsync() });
    });
    g.MapPut("", async (SettingsInput input, HttpContext h, VanDb db) => {
      var a = await Access.Resolve(h, db); if (a is null) return Access.Denied();
      var key = input.PixKey?.Trim() ?? "";
      if (key.Length > 100) return Access.Invalid("Chave PIX muito longa.");
      var tenant = await db.Tenants.SingleAsync(x => x.Id == a.TenantId);
      tenant.PixKey = key;
      Access.Audit(db, a, "Update", "Settings", tenant.Id); await db.SaveChangesAsync();
      return Results.NoContent();
    });
  }
}
