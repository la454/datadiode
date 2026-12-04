using System.Text;
using DataDiode.Authorization.Constants;
using DataDiode.Authorization.Interfaces;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;

namespace DataDiode.Authorization.Controllers;

/// <summary>
/// The audit log screen: sign-ins, refused calls, user / role / file changes. Needs "audit.view".
/// The audit report (CSV file; the page's print button) also needs "reports.print".
/// </summary>
[ApiController]
[Route("api/admin/audit-logs")]
public class AuditLogsController : ControllerBase
{
    private readonly AppDb _db;
    private readonly IAuditService _audit;
    private readonly IIdentityService _identity;

    public AuditLogsController(AppDb db, IAuditService audit, IIdentityService identity)
    {
        _db = db;
        _audit = audit;
        _identity = identity;
    }

    /// <summary>The filter of the screen, shared by the list and the CSV report so both show the same rows.</summary>
    private IQueryable<AuditLog> Filtered(string? action, string? search, bool? success)
    {
        var q = _db.AuditLogs.AsNoTracking().AsQueryable();
        if (!string.IsNullOrWhiteSpace(action)) { var a = action.Trim(); q = q.Where(x => x.Action == a); }
        if (success.HasValue) q = q.Where(x => x.Success == success.Value);
        if (!string.IsNullOrWhiteSpace(search))
        {
            var s = search.Trim();
            q = q.Where(x => (x.Username != null && x.Username.Contains(s)) || (x.Details != null && x.Details.Contains(s))
                          || (x.EntityId != null && x.EntityId.Contains(s)) || (x.IpAddress != null && x.IpAddress.Contains(s)));
        }
        return q;
    }

    [HasPermission(Permissions.AuditView)]
    [HttpGet]
    public async Task<IActionResult> List(string? action = null, string? search = null, bool? success = null, int take = 200)
    {
        var rows = await Filtered(action, search, success)
            .OrderByDescending(x => x.CreatedAt).ThenByDescending(x => x.AuditLogId).Take(Math.Clamp(take, 1, 1000)).ToListAsync();
        return Ok(rows.Select(x => new
        {
            id = x.AuditLogId, userId = x.UserId, username = x.Username, action = x.Action, entityType = x.EntityType, entityId = x.EntityId,
            details = x.Details, ipAddress = x.IpAddress, success = x.Success, errorMessage = x.ErrorMessage,
            createdAt = DateTime.SpecifyKind(x.CreatedAt, DateTimeKind.Utc)
        }));
    }

    [HasPermission(Permissions.AuditView)]
    [HttpGet("actions")]
    public async Task<IActionResult> Actions() =>
        Ok(await _db.AuditLogs.AsNoTracking().Select(x => x.Action).Distinct().OrderBy(x => x).ToListAsync());

    /// <summary>The audit report as a CSV file (opens in Excel with the Arabic headings), for the rows the screen is showing. Needs "audit.view" and "reports.print".</summary>
    [HasPermission(Permissions.AuditView)]
    [HasPermission(Permissions.ReportsPrint)]
    [HttpGet("report.csv")]
    public async Task<IActionResult> Report(string? action = null, string? search = null, bool? success = null, int take = 1000)
    {
        static string Q(string? s) => "\"" + (s ?? "").Replace("\"", "\"\"") + "\"";
        var rows = await Filtered(action, search, success)
            .OrderByDescending(x => x.CreatedAt).ThenByDescending(x => x.AuditLogId).Take(Math.Clamp(take, 1, 5000)).ToListAsync();
        var sb = new StringBuilder();
        sb.AppendLine(string.Join(",", new[] { "الوقت (UTC)", "المستخدم", "الإجراء", "الكيان", "المعرّف", "التفاصيل", "العنوان", "النتيجة", "رسالة الخطأ" }.Select(Q)));
        foreach (var x in rows)
            sb.AppendLine(string.Join(",", new[]
            {
                Q(x.CreatedAt.ToString("yyyy-MM-dd HH:mm:ss")), Q(x.Username), Q(x.Action), Q(x.EntityType), Q(x.EntityId), Q(x.Details), Q(x.IpAddress),
                Q(x.Success ? "نجحت" : "رُفضت / فشلت"), Q(x.ErrorMessage),
            }));
        await _audit.LogAsync(AuditActions.ReportExported, _identity.GetCurrentUserId(), _identity.GetCurrentUserName(), "Report", "audit",
                              "Exported the audit report (" + rows.Count + " rows).", true, null,
                              HttpContext.Connection.RemoteIpAddress?.ToString(), Request.Headers.UserAgent.ToString());
        var bytes = new UTF8Encoding(true).GetPreamble().Concat(Encoding.UTF8.GetBytes(sb.ToString())).ToArray();   // BOM: Excel reads the Arabic correctly
        return File(bytes, "text/csv; charset=utf-8", $"datadiode-audit-report-{DateTime.UtcNow:yyyyMMdd-HHmm}.csv");
    }
}
