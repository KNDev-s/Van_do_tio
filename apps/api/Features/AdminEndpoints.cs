using Microsoft.AspNetCore.Identity;
using Microsoft.EntityFrameworkCore;
using VanEscolar.Api.Data;
using VanEscolar.Api.Domain;
using VanEscolar.Api.Infrastructure;
namespace VanEscolar.Api.Features;
public sealed record ClientInput(string Email, string OperationName, string Password);
public static class AdminEndpoints {
  public static void MapAdminFeatures(this WebApplication app) {
    var g = app.MapGroup("/api/v1/admin").RequireAuthorization();

    // Lista só o nome e o e-mail de cada acesso: o administrador não vê os dados das outras operações.
    g.MapGet("/clients", async (HttpContext h, VanDb db) => {
      var a = await Access.Resolve(h, db); if (a is null || !await Access.IsPlatformAdmin(db, a.TenantId)) return Access.Denied();
      var clients = await (from m in db.Memberships.AsNoTracking()
                           join t in db.Tenants.AsNoTracking() on m.TenantId equals t.Id
                           join u in db.Users.AsNoTracking() on m.UserId equals u.Id
                           where m.Role == "TenantOwner" && m.Active && t.Id != a.TenantId
                           orderby t.CreatedAtUtc descending
                           select new { id = t.Id, operationName = t.DisplayName, email = u.Email, createdAtUtc = t.CreatedAtUtc }).ToListAsync();
      return Results.Ok(clients);
    });

    g.MapPost("/clients", async (ClientInput input, HttpContext h, VanDb db, UserManager<AppUser> users) => {
      var a = await Access.Resolve(h, db); if (a is null || !await Access.IsPlatformAdmin(db, a.TenantId)) return Access.Denied();
      var email = input.Email?.Trim() ?? ""; var operation = input.OperationName?.Trim() ?? ""; var password = input.Password ?? "";
      if (email.Length > 200 || !new System.ComponentModel.DataAnnotations.EmailAddressAttribute().IsValid(email)) return Access.Invalid("Informe um e-mail válido.");
      if (operation.Length is < 2 or > 120) return Access.Invalid("Informe o nome da operação.");
      if (password.Length < 12 || !password.Any(char.IsUpper) || !password.Any(char.IsLower) || !password.Any(char.IsDigit) || password.All(char.IsLetterOrDigit))
        return Access.Invalid("A senha precisa de 12 caracteres ou mais, com maiúscula, minúscula, número e símbolo.");
      if (await users.FindByEmailAsync(email) is not null) return Access.Conflict("Já existe um acesso com este e-mail.");
      try { await Bootstrap.Create(db, users, email, password, operation); }
      catch (InvalidOperationException e) { return Access.Invalid(e.Message); }
      return Results.NoContent();
    });
  }
}
