using Microsoft.EntityFrameworkCore;
using VanEscolar.Api.Data;
using VanEscolar.Api.Domain;
using VanEscolar.Api.Infrastructure;
namespace VanEscolar.Api.Features;
public sealed record TripMarkInput(Guid StudentId, DateOnly Date, string Direction, string? Status);
public sealed record PickupPointInput(double? Lat, double? Lng);
public static class TripEndpoints {
  public static void MapTripFeatures(this WebApplication app) {
    var g = app.MapGroup("/api/v1").RequireAuthorization();

    g.MapGet("/trip-marks", async (DateOnly date, HttpContext h, VanDb db) => {
      var a = await Access.Resolve(h, db); if (a is null) return Access.Denied();
      return Results.Ok(await db.TripMarks.AsNoTracking().Where(x => x.TenantId == a.TenantId && x.Date == date)
        .Select(x => new { x.StudentId, x.Direction, x.Status }).ToListAsync());
    });

    // Ponto da casa, gravado pelo motorista na porta. Os dois valores nulos apagam.
    g.MapPut("/students/{id:guid}/pickup-point", async (Guid id, PickupPointInput input, HttpContext h, VanDb db) => {
      var a = await Access.Resolve(h, db); if (a is null) return Access.Denied();
      if (input.Lat.HasValue != input.Lng.HasValue || input.Lat is < -90 or > 90 || input.Lng is < -180 or > 180) return Access.Invalid("Localização inválida.");
      var student = await db.Students.SingleOrDefaultAsync(x => x.Id == id && x.TenantId == a.TenantId);
      if (student is null) return Access.Missing();
      student.PickupLat = input.Lat; student.PickupLng = input.Lng;
      Access.Audit(db, a, "PickupPoint", "Student", id); await db.SaveChangesAsync();
      return Results.NoContent();
    });

    // Status nulo desfaz a marcação (o aluno volta a ficar pendente).
    g.MapPut("/trip-marks", async (TripMarkInput input, HttpContext h, VanDb db) => {
      var a = await Access.Resolve(h, db); if (a is null) return Access.Denied();
      if (input.Direction is not ("Ida" or "Volta") || input.Status is not (null or "Boarded" or "Absent" or "Dropped" or "WithParents") || input.Date == default) return Access.Invalid("Marcação inválida.");
      if (!await db.Students.AnyAsync(x => x.Id == input.StudentId && x.TenantId == a.TenantId)) return Access.Missing();
      var mark = await db.TripMarks.SingleOrDefaultAsync(x => x.TenantId == a.TenantId && x.Date == input.Date && x.Direction == input.Direction && x.StudentId == input.StudentId);
      if (input.Status is null) { if (mark is not null) db.TripMarks.Remove(mark); }
      else {
        if (mark is null) { mark = new TripMark { TenantId = a.TenantId, StudentId = input.StudentId, Date = input.Date, Direction = input.Direction }; db.TripMarks.Add(mark); }
        mark.Status = input.Status; mark.MarkedByUserId = a.UserId; mark.MarkedAtUtc = DateTime.UtcNow;
      }
      if (mark is not null) Access.Audit(db, a, input.Status ?? "Unmarked", "TripMark", mark.Id);
      await db.SaveChangesAsync();
      return Results.NoContent();
    });
  }
}
