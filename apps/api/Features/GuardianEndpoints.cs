using System.Security.Cryptography;
using Microsoft.AspNetCore.WebUtilities;
using Microsoft.EntityFrameworkCore;
using VanEscolar.Api.Data;
using VanEscolar.Api.Domain;
using VanEscolar.Api.Infrastructure;
namespace VanEscolar.Api.Features;
public sealed record GuardianAbsenceInput(DateOnly Date, string Period, string? Reason);
public static class GuardianEndpoints {
  public const string Header = "X-Guardian-Token";
  private const int DaysAhead = 30;
  // Só o hash fica no banco: quem ler o banco não consegue usar o link de ninguém.
  private static string Hash(string token) => Convert.ToHexString(SHA256.HashData(System.Text.Encoding.UTF8.GetBytes(token)));
  private static async Task<(GuardianLink Link, Student Student)?> Resolve(HttpContext h, VanDb db) {
    var token = h.Request.Headers[Header].ToString();
    if (token.Length is < 20 or > 100) return null;
    var hash = Hash(token);
    var link = await db.GuardianLinks.AsNoTracking().SingleOrDefaultAsync(x => x.TokenHash == hash);
    if (link is null) return null;
    var student = await db.Students.AsNoTracking().SingleOrDefaultAsync(x => x.Id == link.StudentId && x.TenantId == link.TenantId && x.Active);
    return student is null ? null : (link, student);
  }
  private static IResult Expired() => Results.Problem(title: "Link inválido", detail: "Este link não vale mais. Peça um novo ao motorista.", statusCode: 404);

  public static void MapGuardianFeatures(this WebApplication app) {
    var owner = app.MapGroup("/api/v1/students/{id:guid}/guardian-link").RequireAuthorization();
    // Gerar de novo invalida o link anterior. O token só aparece nesta resposta.
    owner.MapPost("", async (Guid id, HttpContext h, VanDb db) => {
      var a = await Access.Resolve(h, db); if (a is null) return Access.Denied();
      if (!await db.Students.AnyAsync(x => x.Id == id && x.TenantId == a.TenantId && x.Active)) return Access.Missing();
      var token = WebEncoders.Base64UrlEncode(RandomNumberGenerator.GetBytes(32));
      var link = await db.GuardianLinks.SingleOrDefaultAsync(x => x.TenantId == a.TenantId && x.StudentId == id);
      if (link is null) { link = new GuardianLink { TenantId = a.TenantId, StudentId = id }; db.GuardianLinks.Add(link); }
      link.TokenHash = Hash(token); link.CreatedAtUtc = DateTime.UtcNow;
      Access.Audit(db, a, "Create", "GuardianLink", link.Id); await db.SaveChangesAsync();
      return Results.Ok(new { token });
    });
    owner.MapDelete("", async (Guid id, HttpContext h, VanDb db) => {
      var a = await Access.Resolve(h, db); if (a is null) return Access.Denied();
      var link = await db.GuardianLinks.SingleOrDefaultAsync(x => x.TenantId == a.TenantId && x.StudentId == id);
      if (link is null) return Access.Missing();
      db.GuardianLinks.Remove(link); Access.Audit(db, a, "Delete", "GuardianLink", link.Id); await db.SaveChangesAsync();
      return Results.NoContent();
    });

    // Área pública: quem tem o link vê só o primeiro nome e as faltas avisadas daquele aluno.
    var open = app.MapGroup("/api/v1/guardian").AllowAnonymous().RequireRateLimiting("guardian");
    open.MapGet("", async (HttpContext h, VanDb db) => {
      if (await Resolve(h, db) is not { } r) return Expired();
      var today = LocalDates.Today();
      var operation = await db.Tenants.AsNoTracking().Where(x => x.Id == r.Link.TenantId).Select(x => x.DisplayName).SingleAsync();
      var notices = await db.Absences.AsNoTracking().Where(x => x.TenantId == r.Link.TenantId && x.StudentId == r.Student.Id && x.Date >= today)
        .OrderBy(x => x.Date).Select(x => new { x.Id, x.Date, x.Period, CanCancel = x.CreatedByUserId == Guid.Empty }).ToListAsync();
      return Results.Ok(new { studentName = r.Student.FullName.Split(' ')[0], operationName = operation, today, notices });
    });
    open.MapPost("/absences", async (GuardianAbsenceInput input, HttpContext h, VanDb db) => {
      if (await Resolve(h, db) is not { } r) return Expired();
      var today = LocalDates.Today();
      if (input.Period is not ("Dia inteiro" or "Ida" or "Volta") || input.Reason?.Length > 250 || input.Date < today || input.Date > today.AddDays(DaysAhead))
        return Access.Invalid($"Escolha uma data entre hoje e os próximos {DaysAhead} dias.");
      var tenant = r.Link.TenantId;
      if (await db.Absences.AnyAsync(x => x.TenantId == tenant && x.StudentId == r.Student.Id && x.Date == input.Date && x.Period == input.Period)) return Results.NoContent();
      // CreatedByUserId vazio identifica aviso feito pelo responsável.
      var notice = new AbsenceNotice { TenantId = tenant, StudentId = r.Student.Id, Date = input.Date, Period = input.Period, Reason = input.Reason?.Trim() ?? "", CreatedByUserId = Guid.Empty };
      db.Absences.Add(notice);
      db.Audits.Add(new AuditEvent { TenantId = tenant, UserId = Guid.Empty, Action = "GuardianCreate", EntityType = "Absence", EntityId = notice.Id });
      await db.SaveChangesAsync();
      return Results.NoContent();
    });
    open.MapDelete("/absences/{id:guid}", async (Guid id, HttpContext h, VanDb db) => {
      if (await Resolve(h, db) is not { } r) return Expired();
      var notice = await db.Absences.SingleOrDefaultAsync(x => x.Id == id && x.TenantId == r.Link.TenantId && x.StudentId == r.Student.Id && x.CreatedByUserId == Guid.Empty);
      if (notice is null || notice.Date < LocalDates.Today()) return Access.Missing();
      db.Absences.Remove(notice);
      db.Audits.Add(new AuditEvent { TenantId = r.Link.TenantId, UserId = Guid.Empty, Action = "GuardianDelete", EntityType = "Absence", EntityId = id });
      await db.SaveChangesAsync();
      return Results.NoContent();
    });
  }
}
