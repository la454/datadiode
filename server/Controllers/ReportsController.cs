using System.Text;
using DataDiode.Authorization;
using DataDiode.Authorization.Constants;
using DataDiode.Authorization.Interfaces;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;

namespace DataDiode.Controllers;

/// <summary>
/// Reports: usage of the folders (files, space, quota) per user and per group, and the activity of the last 30 days.
/// Viewing needs "reports.view"; the CSV export (and the print button of the page) need "reports.print".
/// </summary>
[ApiController]
[Route("api/reports")]
[Authorize]
public class ReportsController(AppDb db, FileStore store, IAuditService audit, IIdentityService identity) : AppControllerBase
{
    private const int Days = 30;

    private sealed record UserRow(AppUser U, string Group, List<string> Roles, int Files, long Used);

    private async Task<List<UserRow>> RowsAsync()
    {
        var users = await db.Users.AsNoTracking().Include(u => u.Group).OrderBy(u => u.Username).ToListAsync();
        var ids = users.Select(u => u.Id).ToList();
        var roleRows = await db.UserRoles.AsNoTracking().Where(x => ids.Contains(x.UserId)).Select(x => new { x.UserId, x.Role.Name }).ToListAsync();
        var roles = roleRows.GroupBy(x => x.UserId).ToDictionary(g => g.Key, g => g.Select(x => x.Name).OrderBy(n => n).ToList());
        return users.Select(u =>
        {
            var files = store.VisibleFiles(u).ToList();
            var r = roles.TryGetValue(u.Id, out var l) ? l : (u.ExternalId.HasValue ? new List<string>() : new List<string> { u.IsAdmin ? AuthRoles.Admin : AuthRoles.User });
            return new UserRow(u, u.Group?.Name ?? "", r, files.Count, files.Sum(f => f.Length));
        }).ToList();
    }

    [HasPermission(Permissions.ReportsView)]
    [HttpGet("summary")]
    public async Task<IActionResult> Summary()
    {
        var rows = await RowsAsync();

        var from = DateTime.UtcNow.Date.AddDays(-(Days - 1));
        var events = await db.AuditLogs.AsNoTracking()
            .Where(a => a.CreatedAt >= from && (a.Action != AuditActions.FileDeleted || a.Success) && (a.Action == AuditActions.Login || a.Action == AuditActions.LoginFailed || a.Action == AuditActions.FileDownloaded || a.Action == AuditActions.FileDeleted))
            .GroupBy(a => new { Day = a.CreatedAt.Date, a.Action })
            .Select(g => new { g.Key.Day, g.Key.Action, N = g.Count() })
            .ToListAsync();
        int Count(DateTime day, string action) => events.Where(e => e.Day == day && e.Action == action).Select(e => e.N).FirstOrDefault();
        var activity = Enumerable.Range(0, Days).Select(i =>
        {
            var d = from.AddDays(i);
            return new
            {
                day = DateTime.SpecifyKind(d, DateTimeKind.Utc),
                logins = Count(d, AuditActions.Login), failedLogins = Count(d, AuditActions.LoginFailed),
                downloads = Count(d, AuditActions.FileDownloaded), deletes = Count(d, AuditActions.FileDeleted),
            };
        }).ToList();

        var groups = await db.Groups.AsNoTracking().OrderBy(g => g.Name).ToListAsync();
        return Ok(new
        {
            generatedAt = DateTime.UtcNow,
            days = Days,
            totals = new
            {
                users = rows.Count, activeUsers = rows.Count(r => r.U.IsActive), admins = rows.Count(r => r.Roles.Contains(AuthRoles.Admin)),
                dashboardUsers = rows.Count(r => r.U.ExternalId.HasValue), groups = groups.Count,
                files = rows.Sum(r => r.Files), usedBytes = rows.Sum(r => r.Used), quotaBytes = rows.Sum(r => r.U.QuotaBytes),
                logins = activity.Sum(a => a.logins), failedLogins = activity.Sum(a => a.failedLogins),
                downloads = activity.Sum(a => a.downloads), deletes = activity.Sum(a => a.deletes),
            },
            users = rows.Select(r => new
            {
                id = r.U.Id, username = r.U.Username, fullName = r.U.DisplayName, email = r.U.Email, isActive = r.U.IsActive, fromDashboard = r.U.ExternalId.HasValue,
                group = r.Group, roles = r.Roles, files = r.Files, usedBytes = r.Used, quotaBytes = r.U.QuotaBytes,
            }),
            groups = groups.Select(g =>
            {
                var m = rows.Where(r => r.U.GroupId == g.Id).ToList();
                return new { id = g.Id, name = g.Name, members = m.Count, files = m.Sum(r => r.Files), usedBytes = m.Sum(r => r.Used) };
            }),
            activity,
        });
    }

    /// <summary>One user's record: their details, an activity summary and their audit entries (newest first). Needs "reports.view" and "audit.view" (it shows audit rows).</summary>
    [HasPermission(Permissions.ReportsView)]
    [HasPermission(Permissions.AuditView)]
    [HttpGet("users/{id:int}")]
    public async Task<IActionResult> UserRecord(int id, int take = 500)
    {
        var u = await db.Users.AsNoTracking().Include(x => x.Group).FirstOrDefaultAsync(x => x.Id == id);
        if (u is null) return NotFound();
        var roles = await db.UserRoles.AsNoTracking().Where(x => x.UserId == id).Select(x => x.Role.Name).OrderBy(n => n).ToListAsync();
        if (roles.Count == 0 && !u.ExternalId.HasValue) roles.Add(u.IsAdmin ? AuthRoles.Admin : AuthRoles.User);
        var files = store.VisibleFiles(u).ToList();

        var mine = db.AuditLogs.AsNoTracking().Where(a => a.UserId == id);
        var total = await mine.CountAsync();
        var records = await mine.OrderByDescending(a => a.CreatedAt).ThenByDescending(a => a.AuditLogId).Take(Math.Clamp(take, 1, 2000)).ToListAsync();
        var counts = await mine.Where(a => a.Action != AuditActions.FileDeleted || a.Success).GroupBy(a => a.Action).Select(g => new { Action = g.Key, N = g.Count() }).ToListAsync();
        int C(string action) => counts.Where(c => c.Action == action).Select(c => c.N).FirstOrDefault();
        var first = await mine.MinAsync(a => (DateTime?)a.CreatedAt);
        var last = await mine.MaxAsync(a => (DateTime?)a.CreatedAt);

        return Ok(new
        {
            generatedAt = DateTime.UtcNow,
            generatedBy = identity.GetCurrentUserName(),
            user = new
            {
                id = u.Id, username = u.Username, fullName = u.DisplayName, email = u.Email, isActive = u.IsActive, fromDashboard = u.ExternalId.HasValue,
                group = u.Group?.Name ?? "", roles, createdAt = DateTime.SpecifyKind(u.CreatedAt, DateTimeKind.Utc),
                files = files.Count, usedBytes = files.Sum(f => f.Length), quotaBytes = u.QuotaBytes,
            },
            summary = new
            {
                total, logins = C(AuditActions.Login), failedLogins = C(AuditActions.LoginFailed), downloads = C(AuditActions.FileDownloaded), deletes = C(AuditActions.FileDeleted),
                refused = await mine.CountAsync(a => !a.Success),
                firstAt = first is null ? (DateTime?)null : DateTime.SpecifyKind(first.Value, DateTimeKind.Utc),
                lastAt = last is null ? (DateTime?)null : DateTime.SpecifyKind(last.Value, DateTimeKind.Utc),
            },
            truncated = total > records.Count,
            records = records.Select(a => new
            {
                id = a.AuditLogId, action = a.Action, details = a.Details, ipAddress = a.IpAddress, success = a.Success, errorMessage = a.ErrorMessage,
                createdAt = DateTime.SpecifyKind(a.CreatedAt, DateTimeKind.Utc),
            }),
        });
    }

    /// <summary>The same user record as a CSV file. Needs "reports.print" and "audit.view".</summary>
    [HasPermission(Permissions.ReportsPrint)]
    [HasPermission(Permissions.AuditView)]
    [HttpGet("users/{id:int}/records.csv")]
    public async Task<IActionResult> UserRecordCsv(int id)
    {
        static string Q(string? s) => "\"" + (s ?? "").Replace("\"", "\"\"") + "\"";
        var u = await db.Users.AsNoTracking().FirstOrDefaultAsync(x => x.Id == id);
        if (u is null) return NotFound();
        var rows = await db.AuditLogs.AsNoTracking().Where(a => a.UserId == id).OrderByDescending(a => a.CreatedAt).ThenByDescending(a => a.AuditLogId).Take(5000).ToListAsync();
        var sb = new StringBuilder();
        sb.AppendLine(string.Join(",", new[] { "الوقت (UTC)", "الإجراء", "التفاصيل", "العنوان", "النتيجة", "رسالة الخطأ" }.Select(Q)));
        foreach (var a in rows)
            sb.AppendLine(string.Join(",", new[] { Q(a.CreatedAt.ToString("yyyy-MM-dd HH:mm:ss")), Q(a.Action), Q(a.Details), Q(a.IpAddress), Q(a.Success ? "نجحت" : "رُفضت / فشلت"), Q(a.ErrorMessage) }));
        await AuditAsync(audit, identity, AuditActions.ReportExported, "Report", "user:" + id, "Exported the record of user " + u.Username + " (" + rows.Count + " rows).");
        var bytes = new UTF8Encoding(true).GetPreamble().Concat(Encoding.UTF8.GetBytes(sb.ToString())).ToArray();
        var safe = new string(u.Username.Where(ch => char.IsLetterOrDigit(ch) || ch == '-' || ch == '_').ToArray());
        return File(bytes, "text/csv; charset=utf-8", $"datadiode-user-{(safe.Length > 0 ? safe : id.ToString())}-{DateTime.UtcNow:yyyyMMdd}.csv");
    }

    /// <summary>The users report as a CSV file (opens in Excel with the Arabic headings). Needs "reports.print".</summary>
    [HasPermission(Permissions.ReportsPrint)]
    [HttpGet("users.csv")]
    public async Task<IActionResult> UsersCsv()
    {
        static string Q(string? s) => "\"" + (s ?? "").Replace("\"", "\"\"") + "\"";
        var rows = await RowsAsync();
        var sb = new StringBuilder();
        sb.AppendLine(string.Join(",", new[] { "اسم المستخدم", "الاسم", "البريد الإلكتروني", "المجموعة", "الأدوار", "الحالة", "المصدر", "عدد الملفات", "المساحة المستخدمة (MB)", "الحصة (MB)" }.Select(Q)));
        foreach (var r in rows)
            sb.AppendLine(string.Join(",", new[]
            {
                Q(r.U.Username), Q(r.U.DisplayName), Q(r.U.Email), Q(r.Group), Q(string.Join(" / ", r.Roles)),
                Q(r.U.IsActive ? "نشط" : "معطّل"), Q(r.U.ExternalId.HasValue ? "لوحة التحكم" : "محلي"),
                r.Files.ToString(), (r.Used / 1048576.0).ToString("0.00", System.Globalization.CultureInfo.InvariantCulture), (r.U.QuotaBytes / 1048576).ToString(),
            }));
        await AuditAsync(audit, identity, AuditActions.ReportExported, "Report", "users", "Exported the users report (" + rows.Count + " users).");
        var bytes = new UTF8Encoding(true).GetPreamble().Concat(Encoding.UTF8.GetBytes(sb.ToString())).ToArray();   // BOM: Excel reads the Arabic correctly
        return File(bytes, "text/csv; charset=utf-8", $"datadiode-users-report-{DateTime.UtcNow:yyyyMMdd}.csv");
    }
}
