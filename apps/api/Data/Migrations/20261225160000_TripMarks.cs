using System;
using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace VanEscolar.Api.Data.Migrations
{
    /// <inheritdoc />
    public partial class TripMarks : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.CreateTable(
                name: "TripMarks",
                columns: table => new
                {
                    Id = table.Column<Guid>(type: "uuid", nullable: false),
                    TenantId = table.Column<Guid>(type: "uuid", nullable: false),
                    StudentId = table.Column<Guid>(type: "uuid", nullable: false),
                    Date = table.Column<DateOnly>(type: "date", nullable: false),
                    Direction = table.Column<string>(type: "text", nullable: false),
                    Status = table.Column<string>(type: "text", nullable: false),
                    MarkedByUserId = table.Column<Guid>(type: "uuid", nullable: false),
                    MarkedAtUtc = table.Column<DateTime>(type: "timestamp with time zone", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_TripMarks", x => x.Id);
                    table.ForeignKey(
                        name: "FK_TripMarks_Students_StudentId",
                        column: x => x.StudentId,
                        principalTable: "Students",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Restrict);
                });

            migrationBuilder.CreateIndex(name: "IX_TripMarks_StudentId", table: "TripMarks", column: "StudentId");

            migrationBuilder.CreateIndex(
                name: "IX_TripMarks_TenantId_Date_Direction_StudentId",
                table: "TripMarks",
                columns: new[] { "TenantId", "Date", "Direction", "StudentId" },
                unique: true);
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder) => migrationBuilder.DropTable(name: "TripMarks");
    }
}
