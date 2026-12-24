using Microsoft.AspNetCore.Identity;
using Microsoft.EntityFrameworkCore;
using VanEscolar.Api.Data;
using VanEscolar.Api.Domain;
namespace VanEscolar.Api.Infrastructure;
public static class Bootstrap {
  // Executado a cada deploy: aplica migrations pendentes e cria o proprietário só na primeira vez.
  public static async Task Setup(IServiceProvider services) {
    using var scope = services.CreateScope();
    var db = scope.ServiceProvider.GetRequiredService<VanDb>();
    await db.Database.MigrateAsync();
    Console.WriteLine("Migrations aplicadas.");
    if (await db.Tenants.AnyAsync()) return;
    if (string.IsNullOrWhiteSpace(Environment.GetEnvironmentVariable("BOOTSTRAP_ADMIN_EMAIL"))) {
      Console.WriteLine("Nenhum proprietário criado: defina as variáveis BOOTSTRAP_* e implante novamente.");
      return;
    }
    await CreateOwner(services);
  }
  public static async Task CreateOwner(IServiceProvider services) {
    using var scope = services.CreateScope();
    var db = scope.ServiceProvider.GetRequiredService<VanDb>();
    var users = scope.ServiceProvider.GetRequiredService<UserManager<AppUser>>();
    string email = Environment.GetEnvironmentVariable("BOOTSTRAP_ADMIN_EMAIL")?.Trim() ?? "";
    string password = Environment.GetEnvironmentVariable("BOOTSTRAP_ADMIN_PASSWORD") ?? "";
    string operation = Environment.GetEnvironmentVariable("BOOTSTRAP_OPERATION_NAME")?.Trim() ?? "Van Escolar Piloto";
    if (string.IsNullOrWhiteSpace(email) || string.IsNullOrWhiteSpace(password) || password.Length < 12)
      throw new InvalidOperationException("Configure BOOTSTRAP_ADMIN_EMAIL, BOOTSTRAP_ADMIN_PASSWORD (mínimo 12 caracteres) e BOOTSTRAP_OPERATION_NAME.");
    if (await db.Tenants.AnyAsync()) throw new InvalidOperationException("A operação já existe. Para criar outro acesso, use --add-owner.");
    await Create(db, users, email, password, operation);
    Console.WriteLine("Proprietário do piloto provisionado. Remova as variáveis BOOTSTRAP_* do ambiente após executar.");
  }

  // Cria um acesso com operação própria (dados isolados). Pergunta os dados no terminal; a senha não fica em variável.
  public static async Task<bool> AddOwner(IServiceProvider services) {
    using var scope = services.CreateScope();
    var db = scope.ServiceProvider.GetRequiredService<VanDb>();
    var users = scope.ServiceProvider.GetRequiredService<UserManager<AppUser>>();
    Console.Write("E-mail do cliente: ");
    var email = Console.ReadLine()?.Trim() ?? "";
    Console.Write("Nome da operação (ex.: Transporte do João): ");
    var operation = Console.ReadLine()?.Trim() ?? "";
    Console.Write("Senha (mínimo 12, com maiúscula, minúscula, número e símbolo): ");
    var password = ReadSecret();
    if (email.Length == 0 || operation.Length == 0 || password.Length == 0) { Console.WriteLine("Nada criado: preencha os três campos."); return false; }
    try { await Create(db, users, email, password, operation); }
    catch (InvalidOperationException e) { Console.WriteLine("Nada criado: " + e.Message); return false; }
    Console.WriteLine($"Acesso criado para {email}.");
    return true;
  }

  private static string ReadSecret() {
    if (Console.IsInputRedirected) return Console.ReadLine() ?? "";
    var text = new System.Text.StringBuilder();
    while (true) {
      var key = Console.ReadKey(intercept: true);
      if (key.Key == ConsoleKey.Enter) { Console.WriteLine(); return text.ToString(); }
      if (key.Key == ConsoleKey.Backspace) { if (text.Length > 0) text.Length--; }
      else if (!char.IsControl(key.KeyChar)) text.Append(key.KeyChar);
    }
  }

  internal static async Task Create(VanDb db, UserManager<AppUser> users, string email, string password, string operation) {
    await using var tx = await db.Database.BeginTransactionAsync();
    var owner = new AppUser { UserName = email, Email = email, EmailConfirmed = true }; // Operator provisioned the pilot owner out of band.
    var result = await users.CreateAsync(owner, password);
    if (!result.Succeeded) throw new InvalidOperationException(string.Join("; ", result.Errors.Select(x => x.Description)));
    var tenant = new Tenant { DisplayName = operation };
    db.Tenants.Add(tenant);
    db.Memberships.Add(new Membership { TenantId = tenant.Id, UserId = owner.Id });
    await db.SaveChangesAsync(); await tx.CommitAsync();
  }
}
