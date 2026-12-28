using Microsoft.EntityFrameworkCore;
using VanEscolar.Api.Data;
using VanEscolar.Api.Domain;
using VanEscolar.Api.Infrastructure;
namespace VanEscolar.Api.Features;

// Edição e exclusão. Regra geral: nada apaga dinheiro recebido sem antes estornar o pagamento.
public static class CrudEndpoints {
  public static void MapCrudFeatures(this WebApplication app) {
    var g = app.MapGroup("/api/v1").RequireAuthorization();

    g.MapPut("/schools/{id:guid}", async (Guid id, SchoolInput input, HttpContext h, VanDb db) => {
      var a = await Access.Resolve(h, db); if (a is null) return Access.Denied();
      var item = await db.Schools.SingleOrDefaultAsync(x => x.Id == id && x.TenantId == a.TenantId);
      if (item is null) return Access.Missing();
      var name = input.Name?.Trim() ?? ""; var address = input.Address?.Trim() ?? "";
      if (name.Length is < 2 or > 120 || address.Length is < 4 or > 240) return Access.Invalid("Informe nome e endereço válidos da escola.");
      if (await db.Schools.AnyAsync(x => x.TenantId == a.TenantId && x.Id != id && x.Name.ToLower() == name.ToLower())) return Access.Conflict("Esta escola já está cadastrada.");
      item.Name = name; item.Address = address;
      foreach (var pupil in await db.Students.Where(x => x.TenantId == a.TenantId && x.SchoolId == id).ToListAsync()) pupil.DropoffAddress = address;
      Access.Audit(db, a, "Update", "School", id); await db.SaveChangesAsync();
      return Results.NoContent();
    });
    g.MapDelete("/schools/{id:guid}", async (Guid id, HttpContext h, VanDb db) => {
      var a = await Access.Resolve(h, db); if (a is null) return Access.Denied();
      var item = await db.Schools.SingleOrDefaultAsync(x => x.Id == id && x.TenantId == a.TenantId);
      if (item is null) return Access.Missing();
      if (await db.Students.AnyAsync(x => x.TenantId == a.TenantId && x.SchoolId == id)) return Access.Conflict("Há alunos nesta escola. Troque a escola deles ou exclua-os antes.");
      db.Schools.Remove(item); Access.Audit(db, a, "Delete", "School", id); await db.SaveChangesAsync();
      return Results.NoContent();
    });

    g.MapPut("/students/{id:guid}", async (Guid id, StudentInput input, HttpContext h, VanDb db) => {
      var a = await Access.Resolve(h, db); if (a is null) return Access.Denied();
      var s = await db.Students.SingleOrDefaultAsync(x => x.Id == id && x.TenantId == a.TenantId);
      if (s is null) return Access.Missing();
      if (input.FullName?.Trim().Length is not >= 3 or > 150 || input.GuardianName?.Trim().Length is not >= 3 or > 150 || input.GuardianPhone?.Trim().Length is not >= 8 or > 30 ||
          input.PickupAddress?.Trim().Length is not >= 4 or > 240 || 
          input.Shift is not ("Manhã" or "Tarde" or "Integral")) return Access.Invalid("Verifique os dados do aluno e responsável.");
      var school = await db.Schools.AsNoTracking().SingleOrDefaultAsync(x => x.Id == input.SchoolId && x.TenantId == a.TenantId && x.Active);
      if (school is null) return Access.Invalid("Escola inválida.");
      s.FullName = input.FullName.Trim(); s.SchoolId = input.SchoolId; s.Shift = input.Shift;
      // Endereço novo invalida o ponto salvo da casa.
      if (s.PickupAddress != input.PickupAddress.Trim()) { s.PickupLat = null; s.PickupLng = null; }
      s.PickupAddress = input.PickupAddress.Trim(); s.DropoffAddress = school.Address; // o desembarque é sempre na escola
      var guardian = await (from sg in db.StudentGuardians join gd in db.Guardians on sg.GuardianId equals gd.Id
        where sg.TenantId == a.TenantId && gd.TenantId == a.TenantId && sg.StudentId == id select gd).FirstOrDefaultAsync();
      if (guardian is not null) { guardian.FullName = input.GuardianName.Trim(); guardian.Phone = input.GuardianPhone.Trim(); }
      Access.Audit(db, a, "Update", "Student", id); await db.SaveChangesAsync();
      return Results.NoContent();
    });
    g.MapDelete("/students/{id:guid}", async (Guid id, HttpContext h, VanDb db) => {
      var a = await Access.Resolve(h, db); if (a is null) return Access.Denied();
      var s = await db.Students.SingleOrDefaultAsync(x => x.Id == id && x.TenantId == a.TenantId);
      if (s is null) return Access.Missing();
      if (await db.Contracts.AnyAsync(x => x.TenantId == a.TenantId && x.StudentId == id)) return Access.Conflict("Este aluno tem contrato. Exclua o contrato antes (em Mensalidades).");
      var links = await db.StudentGuardians.Where(x => x.TenantId == a.TenantId && x.StudentId == id).ToListAsync();
      var guardianIds = links.Select(x => x.GuardianId).ToArray();
      var orphans = await db.Guardians.Where(x => x.TenantId == a.TenantId && guardianIds.Contains(x.Id) && !db.StudentGuardians.Any(l => l.GuardianId == x.Id && l.StudentId != id)).ToListAsync();
      db.TripMarks.RemoveRange(await db.TripMarks.Where(x => x.TenantId == a.TenantId && x.StudentId == id).ToListAsync());
      db.GuardianLinks.RemoveRange(await db.GuardianLinks.Where(x => x.TenantId == a.TenantId && x.StudentId == id).ToListAsync());
      db.Absences.RemoveRange(await db.Absences.Where(x => x.TenantId == a.TenantId && x.StudentId == id).ToListAsync());
      db.StudentGuardians.RemoveRange(links); db.Guardians.RemoveRange(orphans); db.Students.Remove(s);
      Access.Audit(db, a, "Delete", "Student", id); await db.SaveChangesAsync();
      return Results.NoContent();
    });

    g.MapPut("/contracts/{id:guid}", async (Guid id, ContractInput input, HttpContext h, VanDb db) => {
      var a = await Access.Resolve(h, db); if (a is null) return Access.Denied();
      if (input.MonthlyAmount <= 0 || input.MonthlyAmount > 999999 || decimal.Round(input.MonthlyAmount, 2) != input.MonthlyAmount || input.DueDay is < 1 or > 28 || input.Installments is < 1 or > 36 ||
          input.StartsOn < new DateOnly(2020,1,1) || input.StartsOn > DateOnly.FromDateTime(DateTime.UtcNow.AddYears(2))) return Access.Invalid("Verifique valor, vencimento, data de início e parcelas.");
      await using var tx = await db.Database.BeginTransactionAsync();
      var c = await db.Contracts.SingleOrDefaultAsync(x => x.Id == id && x.TenantId == a.TenantId);
      if (c is null) return Access.Missing();
      c.MonthlyAmount = input.MonthlyAmount; c.DueDay = input.DueDay; c.StartsOn = input.StartsOn; c.Installments = input.Installments;
      // Cobranças sem nenhum recebimento acompanham o contrato; as que já receberam ficam como estão.
      var charges = await LockContractCharges(db, a, id);
      var (paid, reversed) = await Payments(db, a, charges);
      var begin = new DateOnly(c.StartsOn.Year, c.StartsOn.Month, 1);
      foreach (var ch in charges.Where(x => !paid.Contains(x.Id))) {
        if (ch.Competence < begin || ch.Competence >= begin.AddMonths(c.Installments)) {
          db.Payments.RemoveRange(reversed.Where(p => p.ChargeId == ch.Id)); db.Charges.Remove(ch);
        } else {
          ch.Amount = c.MonthlyAmount; ch.DueDate = new DateOnly(ch.Competence.Year, ch.Competence.Month, c.DueDay); ch.Status = "Open";
        }
      }
      Access.Audit(db, a, "Update", "Contract", id); await db.SaveChangesAsync(); await tx.CommitAsync();
      return Results.NoContent();
    });
    g.MapDelete("/contracts/{id:guid}", async (Guid id, HttpContext h, VanDb db) => {
      var a = await Access.Resolve(h, db); if (a is null) return Access.Denied();
      await using var tx = await db.Database.BeginTransactionAsync();
      var c = await db.Contracts.SingleOrDefaultAsync(x => x.Id == id && x.TenantId == a.TenantId);
      if (c is null) return Access.Missing();
      var charges = await LockContractCharges(db, a, id);
      var (paid, reversed) = await Payments(db, a, charges);
      if (paid.Count > 0) return Access.Conflict("Há pagamentos recebidos neste contrato. Estorne-os antes de excluir.");
      db.Payments.RemoveRange(reversed); db.Charges.RemoveRange(charges); db.Contracts.Remove(c);
      Access.Audit(db, a, "Delete", "Contract", id); await db.SaveChangesAsync(); await tx.CommitAsync();
      return Results.NoContent();
    });

    g.MapPut("/charges/{id:guid}", async (Guid id, ChargeInput input, HttpContext h, VanDb db) => {
      var a = await Access.Resolve(h, db); if (a is null) return Access.Denied();
      if (input.Amount <= 0 || input.Amount > 999999 || decimal.Round(input.Amount, 2) != input.Amount || input.DueDate < new DateOnly(2020,1,1)) return Access.Invalid("Verifique valor e vencimento.");
      await using var tx = await db.Database.BeginTransactionAsync();
      var ch = await LockCharge(db, a, id); if (ch is null) return Access.Missing();
      decimal already = await db.Payments.Where(x => x.TenantId == a.TenantId && x.ChargeId == id && !x.Reversed).SumAsync(x => (decimal?)x.Amount) ?? 0;
      if (input.Amount < already) return Access.Conflict("O valor não pode ser menor do que o já recebido.");
      ch.Amount = input.Amount; ch.DueDate = input.DueDate; ch.Status = already == input.Amount ? "Paid" : "Open";
      Access.Audit(db, a, "Update", "Charge", id); await db.SaveChangesAsync(); await tx.CommitAsync();
      return Results.NoContent();
    });
    g.MapDelete("/charges/{id:guid}", async (Guid id, HttpContext h, VanDb db) => {
      var a = await Access.Resolve(h, db); if (a is null) return Access.Denied();
      await using var tx = await db.Database.BeginTransactionAsync();
      var ch = await LockCharge(db, a, id); if (ch is null) return Access.Missing();
      var (paid, reversed) = await Payments(db, a, [ch]);
      if (paid.Count > 0) return Access.Conflict("Há pagamento recebido nesta mensalidade. Estorne antes de excluir.");
      db.Payments.RemoveRange(reversed); db.Charges.Remove(ch);
      Access.Audit(db, a, "Delete", "Charge", id); await db.SaveChangesAsync(); await tx.CommitAsync();
      return Results.NoContent();
    });

    g.MapGet("/charges/{id:guid}/payments", async (Guid id, HttpContext h, VanDb db) => {
      var a = await Access.Resolve(h, db); if (a is null) return Access.Denied();
      return Results.Ok(await db.Payments.AsNoTracking().Where(p => p.TenantId == a.TenantId && p.ChargeId == id && !p.Reversed)
        .OrderBy(p => p.PaidAtUtc).Select(p => new { p.Id, p.Amount, p.Method, p.PaidAtUtc }).ToListAsync());
    });
    g.MapDelete("/payments/{id:guid}", async (Guid id, HttpContext h, VanDb db) => {
      var a = await Access.Resolve(h, db); if (a is null) return Access.Denied();
      await using var tx = await db.Database.BeginTransactionAsync();
      var chargeId = await db.Payments.AsNoTracking().Where(x => x.Id == id && x.TenantId == a.TenantId).Select(x => (Guid?)x.ChargeId).SingleOrDefaultAsync();
      if (chargeId is null) return Access.Missing();
      var ch = await LockCharge(db, a, chargeId.Value); if (ch is null) return Access.Missing();
      var p = await db.Payments.SingleAsync(x => x.Id == id && x.TenantId == a.TenantId);
      p.Reversed = true; ch.Status = "Open"; // estorno: o registro fica, mas deixa de contar
      Access.Audit(db, a, "Reverse", "Payment", id); await db.SaveChangesAsync(); await tx.CommitAsync();
      return Results.NoContent();
    });

    g.MapPut("/expenses/{id:guid}", async (Guid id, ExpenseInput input, HttpContext h, VanDb db) => {
      var a = await Access.Resolve(h, db); if (a is null) return Access.Denied();
      var e = await db.Expenses.SingleOrDefaultAsync(x => x.Id == id && x.TenantId == a.TenantId && x.Status == "Active");
      if (e is null) return Access.Missing();
      string[] categories = ["Combustível", "Manutenção", "Seguro", "Impostos e taxas", "Pedágio/estacionamento", "Limpeza", "Administrativo", "Outros"];
      if (!categories.Contains(input.Category) || input.Amount <= 0 || input.Amount > 999999 || decimal.Round(input.Amount, 2) != input.Amount || input.Description?.Trim().Length is not >= 3 or > 240 || input.Date < new DateOnly(2020,1,1)) return Access.Invalid("Despesa inválida.");
      e.Category = input.Category; e.Description = input.Description.Trim(); e.Amount = input.Amount; e.Date = input.Date;
      Access.Audit(db, a, "Update", "Expense", id); await db.SaveChangesAsync();
      return Results.NoContent();
    });
    g.MapDelete("/expenses/{id:guid}", async (Guid id, HttpContext h, VanDb db) => {
      var a = await Access.Resolve(h, db); if (a is null) return Access.Denied();
      var e = await db.Expenses.SingleOrDefaultAsync(x => x.Id == id && x.TenantId == a.TenantId && x.Status == "Active");
      if (e is null) return Access.Missing();
      e.Status = "Deleted"; Access.Audit(db, a, "Delete", "Expense", id); await db.SaveChangesAsync();
      return Results.NoContent();
    });

    g.MapPut("/absences/{id:guid}", async (Guid id, AbsenceInput input, HttpContext h, VanDb db) => {
      var a = await Access.Resolve(h, db); if (a is null) return Access.Denied();
      var notice = await db.Absences.SingleOrDefaultAsync(x => x.Id == id && x.TenantId == a.TenantId);
      if (notice is null) return Access.Missing();
      if (input.Period is not ("Dia inteiro" or "Ida" or "Volta") || input.Reason?.Length > 250 || input.Date < new DateOnly(2020,1,1)) return Access.Invalid("Ausência inválida.");
      if (!await db.Students.AnyAsync(x => x.TenantId == a.TenantId && x.Id == input.StudentId)) return Access.Invalid("Aluno inválido.");
      notice.StudentId = input.StudentId; notice.Date = input.Date; notice.Period = input.Period; notice.Reason = input.Reason?.Trim() ?? "";
      Access.Audit(db, a, "Update", "Absence", id); await db.SaveChangesAsync();
      return Results.NoContent();
    });
    g.MapDelete("/absences/{id:guid}", async (Guid id, HttpContext h, VanDb db) => {
      var a = await Access.Resolve(h, db); if (a is null) return Access.Denied();
      var notice = await db.Absences.SingleOrDefaultAsync(x => x.Id == id && x.TenantId == a.TenantId);
      if (notice is null) return Access.Missing();
      db.Absences.Remove(notice); Access.Audit(db, a, "Delete", "Absence", id); await db.SaveChangesAsync();
      return Results.NoContent();
    });
  }

  // O bloqueio das linhas impede que um pagamento simultâneo entre no meio da alteração.
  private static Task<Charge?> LockCharge(VanDb db, TenantAccess a, Guid id) =>
    db.Charges.FromSqlInterpolated($"SELECT * FROM \"Charges\" WHERE \"Id\" = {id} AND \"TenantId\" = {a.TenantId} FOR UPDATE").SingleOrDefaultAsync();
  private static Task<List<Charge>> LockContractCharges(VanDb db, TenantAccess a, Guid contractId) =>
    db.Charges.FromSqlInterpolated($"SELECT * FROM \"Charges\" WHERE \"ContractId\" = {contractId} AND \"TenantId\" = {a.TenantId} FOR UPDATE").ToListAsync();
  private static async Task<(HashSet<Guid> Paid, List<Payment> Reversed)> Payments(VanDb db, TenantAccess a, List<Charge> charges) {
    var ids = charges.Select(x => x.Id).ToArray();
    var all = await db.Payments.Where(p => p.TenantId == a.TenantId && ids.Contains(p.ChargeId)).ToListAsync();
    return (all.Where(p => !p.Reversed).Select(p => p.ChargeId).ToHashSet(), all.Where(p => p.Reversed).ToList());
  }
}
public sealed record ChargeInput(decimal Amount, DateOnly DueDate);
