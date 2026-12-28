using System;
using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace VanEscolar.Api.Data.Migrations
{
    /// <inheritdoc />
    public partial class StudentPickupPoint : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.AddColumn<double>(name: "PickupLat", table: "Students", type: "double precision", nullable: true);
            migrationBuilder.AddColumn<double>(name: "PickupLng", table: "Students", type: "double precision", nullable: true);
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropColumn(name: "PickupLat", table: "Students");
            migrationBuilder.DropColumn(name: "PickupLng", table: "Students");
        }
    }
}
