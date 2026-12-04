// REFERENCE CODE for the backend of the other application. It is NOT compiled here.
// Rename the placeholders to match your project:
//   SelfLearningDbContext      -> your DbContext
//   User, Role, UserRole       -> your entities (User needs PublicUserId (Guid), FullName, Email, IsActive (bool))
//   DashboardUser              -> must match the JSON the dashboard API returns (use [JsonPropertyName] if names differ)
// Add your own authorization attribute above the controller (e.g. [Authorize] / [HasPermission("...")]).
//
// Needs in appsettings.json (see appsettings.sample.json):
//   "ApiBackendPath": "https://dashboard.yourschool.com/api",
//   "DashboardAppId": "00000000-0000-0000-0000-000000000000"
// Nothing to register in Program.cs: the controller reads ApiBackendPath from IConfiguration and calls the dashboard API itself.

using System;
using System.Collections.Generic;
using System.Linq;
using System.Net.Http;
using System.Net.Http.Json;
using System.Text.Json.Serialization;
using System.Threading.Tasks;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Configuration;

[ApiController]
[Route("api/admin")]                       // final URLs: /api/admin/roles, /api/admin/users, ...
public class AdminController : ControllerBase
{
    private static readonly HttpClient Http = new HttpClient { Timeout = TimeSpan.FromSeconds(30) };

    private readonly SelfLearningDbContext _db;
    private readonly IConfiguration _config;

    public AdminController(SelfLearningDbContext db, IConfiguration config)
    {
        _db = db;
        _config = config;
    }

    // ------------------------------------------------------------------ GET /api/admin/roles
    // The page reads: id, name (and nameAr if you have it).
    [HttpGet("roles")]
    public async Task<IActionResult> Roles()
    {
        var roles = await _db.Roles.AsNoTracking()
            .OrderBy(r => r.Name)
            .Select(r => new { id = r.Id, name = r.Name })
            .ToListAsync();
        return Ok(roles);
    }

    // ------------------------------------------------------------------ GET /api/admin/users?search=
    // The page reads: userId, fullName, email, externalId, isActive, roleIds (a list of role ids).
    // Do NOT filter out inactive users here, so the page can show the ones the sync switched off.
    [HttpGet("users")]
    public async Task<IActionResult> Users(string search = null)
    {
        var q = _db.Users.AsNoTracking().AsQueryable();

        if (!string.IsNullOrWhiteSpace(search))
        {
            var s = search.Trim();
            q = q.Where(u => u.FullName.Contains(s) || u.Email.Contains(s));
        }

        var users = await q
            .OrderBy(u => u.FullName)
            .Select(u => new
            {
                userId     = u.UserId,
                fullName   = u.FullName,
                email      = u.Email,
                externalId = u.PublicUserId,
                isActive   = u.IsActive,
                roleIds    = _db.UserRoles.Where(x => x.UserId == u.UserId).Select(x => x.RoleId).ToList()
            })
            .ToListAsync();

        return Ok(users);
    }

    // ------------------------------------------------------------------ PUT /api/admin/users/{userId}/roles/{roleId}   (add one role)
    // Change [HttpPut] to [HttpPost] if your API uses POST, and set the same verb in addRole() of the page service.
    [HttpPut("users/{userId:int}/roles/{roleId:int}")]
    public async Task<IActionResult> AddRole(int userId, int roleId)
    {
        if (!await _db.Users.AnyAsync(u => u.UserId == userId)) return NotFound();
        if (!await _db.Roles.AnyAsync(r => r.Id == roleId)) return NotFound();
        if (await _db.UserRoles.AnyAsync(x => x.UserId == userId && x.RoleId == roleId))
            return Ok(new { ok = true });                       // already assigned

        _db.UserRoles.Add(new UserRole { UserId = userId, RoleId = roleId });
        await _db.SaveChangesAsync();
        return Ok(new { ok = true });
    }

    // ------------------------------------------------------------------ DELETE /api/admin/users/{userId}/roles/{roleId}   (remove one role)
    [HttpDelete("users/{userId:int}/roles/{roleId:int}")]
    public async Task<IActionResult> RemoveRole(int userId, int roleId)
    {
        var ur = await _db.UserRoles.FirstOrDefaultAsync(x => x.UserId == userId && x.RoleId == roleId);
        if (ur == null) return NotFound();

        _db.UserRoles.Remove(ur);
        await _db.SaveChangesAsync();
        return Ok(new { ok = true });
    }

    // ------------------------------------------------------------------ POST /api/admin/users/sync   (the "مزامنة" button)
    // 1) calls the dashboard API  {ApiBackendPath}/apps/{DashboardAppId}/users  and gets the users of this application
    // 2) users found in the dashboard     -> IsActive = true  (inserted if new, updated if changed / was inactive)
    // 3) users NOT found in the dashboard -> IsActive = false (only users that have a PublicUserId, so local users are never switched off)
    // 4) answers { added, updated, deactivated } - the page shows them in the result pop-up.
    // In the page set:  SYNC_PATH = '/admin/users/sync'  and  SYNC_METHOD = 'POST'.
    [HttpPost("users/sync")]
    public async Task<IActionResult> Sync()
    {
        List<DashboardUser> dash;
        try { dash = await GetDashboardUsersAsync(); }
        catch (Exception ex) when (ex is HttpRequestException || ex is System.Text.Json.JsonException
                                   || ex is TaskCanceledException || ex is InvalidOperationException)
        {
            // dashboard unreachable / 401 / bad JSON / timeout / missing setting -> clear message, nothing is changed
            return StatusCode(502, new { message = "تعذّر الاتصال بواجهة اللوحة: " + ex.Message });
        }

        dash = dash ?? new List<DashboardUser>();

        // Keep only users with a real id, one row per id (an empty id would be saved as 00000000-...).
        dash = dash.Where(d => d.Id != Guid.Empty).GroupBy(d => d.Id).Select(g => g.First()).ToList();

        // Safety: a failed / empty dashboard answer must not switch everybody off.
        if (dash.Count == 0)
            return BadRequest(new { message = "لم يتم استرجاع أي مستخدمين من اللوحة. لم يتم تغيير شيء." });

        var ids = dash.Select(d => d.Id).ToHashSet();
        var added = new List<object>();
        var updated = new List<object>();
        var deactivated = new List<object>();

        var existing = await _db.Users.ToListAsync();
        var byExt = existing.Where(u => u.PublicUserId != Guid.Empty)
                            .GroupBy(u => u.PublicUserId)
                            .ToDictionary(g => g.Key, g => g.First());

        foreach (var d in dash)                                  // in the dashboard -> IsActive = true
        {
            if (byExt.TryGetValue(d.Id, out var u))
            {
                bool changed = u.FullName != d.DisplayName || u.Email != d.Email || u.IsActive == false;
                if (changed)
                {
                    u.FullName = d.DisplayName;
                    u.Email    = d.Email;
                    u.IsActive = true;                           // found -> active
                    updated.Add(new { fullName = u.FullName, email = u.Email });
                }
            }
            else
            {
                _db.Users.Add(new User { PublicUserId = d.Id, FullName = d.DisplayName, Email = d.Email, IsActive = true });
                added.Add(new { fullName = d.DisplayName, email = d.Email });
            }
        }

        // not in the dashboard -> inactive (users without a PublicUserId are never touched)
        foreach (var u in existing.Where(x => x.IsActive && x.PublicUserId != Guid.Empty && !ids.Contains(x.PublicUserId)))
        {
            u.IsActive = false;
            deactivated.Add(new { fullName = u.FullName, email = u.Email });
        }

        await _db.SaveChangesAsync();
        return Ok(new { added, updated, deactivated });
    }

    // Calls the dashboard API:  GET {ApiBackendPath}/apps/{DashboardAppId}/users
    private async Task<List<DashboardUser>> GetDashboardUsersAsync()
    {
        var path  = (_config["ApiBackendPath"] ?? "").TrimEnd('/');
        var appId = _config.GetValue<Guid>("DashboardAppId");
        if (string.IsNullOrWhiteSpace(path)) throw new InvalidOperationException("ApiBackendPath is missing in appsettings.json.");
        if (appId == Guid.Empty) throw new InvalidOperationException("DashboardAppId (a GUID) is missing in appsettings.json.");

        var users = await Http.GetFromJsonAsync<List<DashboardUser>>($"{path}/apps/{appId}/users");
        return users ?? new List<DashboardUser>();
    }
}

// Must match the JSON the dashboard returns. Put the EXACT field names of the dashboard JSON inside [JsonPropertyName("...")].
// (The dashboard sends the name as "fullName" and the email as "email". Change "id" if its id field has another name.)
public class DashboardUser
{
    [JsonPropertyName("id")]       public Guid Id { get; set; }
    [JsonPropertyName("fullName")] public string DisplayName { get; set; }
    [JsonPropertyName("email")]    public string Email { get; set; }
}
