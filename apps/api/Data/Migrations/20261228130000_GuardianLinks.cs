using System;
using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace VanEscolar.Api.Data.Migrations
{
    /// <inheritdoc />
    public partial class GuardianLinks : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.CreateTable(
                name: "GuardianLinks",
                columns: table => new
                {
                    Id = table.Column<Guid>(type: "uuid", nullable: false),
                    TenantId = table.Column<Guid>(type: "uuid", nullable: false),
                    StudentId = table.Column<Guid>(type: "uuid", nullable: false),
                    TokenHash = table.Column<string>(type: "text", nullable: false),
                    CreatedAtUtc = table.Column<DateTime>(type: "timestamp with time zone", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_GuardianLinks", x => x.Id);
                    table.ForeignKey(name: "FK_GuardianLinks_Students_StudentId", column: x => x.StudentId,
                        principalTable: "Students", principalColumn: "Id", onDelete: ReferentialAction.Restrict);
                });

            migrationBuilder.CreateIndex(name: "IX_GuardianLinks_StudentId", table: "GuardianLinks", column: "StudentId");
            migrationBuilder.CreateIndex(name: "IX_GuardianLinks_TokenHash", table: "GuardianLinks", column: "TokenHash", unique: true);
            migrationBuilder.CreateIndex(name: "IX_GuardianLinks_TenantId_StudentId", table: "GuardianLinks", columns: new[] { "TenantId", "StudentId" }, unique: true);
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropTable(name: "GuardianLinks");
        }
    }
}
