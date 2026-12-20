// 세렌디피티 UI 부품 가져오기 (ui-parts) — 웹 저장소의 assets/ui/*.json → Unity UI Toolkit 파일.
// tools/ui-to-unity.mjs 와 같은 변환 (둘 중 하나를 고치면 같이 고친다). 대응표: docs/notes/ui-parts.md 「Unity 이식 대응표」.
//
// 메뉴 Pogeun ▸ UI 가져오기 : 저장소 폴더(처음 한 번 고름, EditorPrefs 에 기억)의 assets/ui/ 를 읽어
//   Assets/UI/Generated/Theme.uss · HUD.uss · HUD.uxml · Strings.csv 를 쓰고,
//   그림 칸 파일을 Assets/UI/Sprites/ 로 복사해 Sprite (2D and UI) + 9칸 테두리로 설정한다.
// 필요: com.unity.nuget.newtonsoft-json (Package Manager ▸ Add by name). Strings.csv 는 Localization ▸ String Table ▸ Import CSV.
// 아직 Unity 프로젝트가 없어 컴파일 확인은 하지 않았다 (2026-12-03).
#if UNITY_EDITOR
using System;
using System.Collections.Generic;
using System.Globalization;
using System.IO;
using System.Linq;
using System.Text;
using Newtonsoft.Json.Linq;
using UnityEditor;
using UnityEngine;

namespace Pogeun.UI.EditorTools
{
    public static class PogeunUiImporter
    {
        const string PrefKey = "Pogeun.UiRepoPath";
        const string OutDir = "Assets/UI/Generated";
        const string SpriteDir = "Assets/UI/Sprites";
        static readonly int[] Alphas = { 10, 20, 35, 50, 70, 85 };
        static readonly string[] Anchors = { "top-left", "top", "top-right", "left", "center", "right", "bottom-left", "bottom", "bottom-right" };
        static readonly string[] Profiles = { "pc", "portrait", "landscape" };
        // 웹 parts.js LAYOUT_ELEMENTS 와 같은 차례·이름
        static readonly (string id, string name)[] Elements =
        {
            ("logo", "로고"), ("clock", "시계"), ("acorns", "도토리"), ("menu", "가방·섬폰·지도 단추"), ("tool", "든 도구"),
            ("hint", "키 안내"), ("act", "행동 안내 (Space·F)"), ("toasts", "알림"), ("tray", "알림 칸 묶음 (행사·운세·등대)"),
        };

        [MenuItem("Pogeun/UI 가져오기")]
        public static void Import()
        {
            var repo = EditorPrefs.GetString(PrefKey, "");
            if (string.IsNullOrEmpty(repo) || !Directory.Exists(Path.Combine(repo, "assets/ui")))
            {
                repo = EditorUtility.OpenFolderPanel("island-life-3d 저장소 폴더 고르기", repo, "");
                if (string.IsNullOrEmpty(repo)) return;
                EditorPrefs.SetString(PrefKey, repo);
            }
            var ui = Path.Combine(repo, "assets/ui");
            var theme = Load(Path.Combine(ui, "theme.json"));
            var strings = Load(Path.Combine(ui, "strings.json"));
            var images = Load(Path.Combine(ui, "images.json"));
            var layout = Load(Path.Combine(ui, "layout.json"));

            Directory.CreateDirectory(OutDir);
            File.WriteAllText(Path.Combine(OutDir, "Theme.uss"), ThemeUss(theme), new UTF8Encoding(false));
            File.WriteAllText(Path.Combine(OutDir, "HUD.uss"), HudUss(layout), new UTF8Encoding(false));
            File.WriteAllText(Path.Combine(OutDir, "HUD.uxml"), HudUxml(layout), new UTF8Encoding(false));
            File.WriteAllText(Path.Combine(OutDir, "Strings.csv"), StringsCsv(strings), new UTF8Encoding(false));
            var n = ImportSprites(images, Path.Combine(ui, "images"));
            AssetDatabase.Refresh();
            Debug.Log($"[Pogeun] UI 가져오기 끝 — {OutDir} (테마·HUD·문구) · 그림 {n}개");
        }

        static JObject Load(string path) => File.Exists(path) ? JObject.Parse(File.ReadAllText(path)) : new JObject();
        static string Kebab(string s) => string.Concat(s.Select(c => char.IsUpper(c) ? "-" + char.ToLowerInvariant(c) : c.ToString()));
        static string F(double v) => v.ToString("0.###", CultureInfo.InvariantCulture);
        static double Num(JToken t, double d = 0) => t != null && t.Type is JTokenType.Integer or JTokenType.Float ? t.Value<double>() : d;

        static int[] HexRgb(string hex)
        {
            if (string.IsNullOrEmpty(hex)) return null;
            var s = hex.TrimStart('#');
            if (s.Length == 3) s = string.Concat(s.Select(c => $"{c}{c}"));
            if (s.Length != 6) return null;
            try { return new[] { Convert.ToInt32(s.Substring(0, 2), 16), Convert.ToInt32(s.Substring(2, 2), 16), Convert.ToInt32(s.Substring(4, 2), 16) }; }
            catch { return null; }
        }

        // ---------------- 테마 → Theme.uss ----------------
        public static string ThemeUss(JObject theme)
        {
            var sb = new StringBuilder();
            sb.Append($"/* 세렌디피티 테마 (assets/ui/theme.json v{theme["version"] ?? 0}) — PogeunUiImporter 가 만듦, 손으로 고치지 말 것 */\n:root {{\n");
            var colors = theme["colors"] as JObject ?? new JObject();
            foreach (var p in colors.Properties())
            {
                var rgb = HexRgb((string)p.Value);
                if (rgb == null) continue;
                sb.Append($"  --pk-{Kebab(p.Name)}: {((string)p.Value).ToUpperInvariant()};\n");
                foreach (var a in Alphas) sb.Append($"  --pk-{Kebab(p.Name)}-a{a}: rgba({rgb[0]}, {rgb[1]}, {rgb[2]}, {F(a / 100.0)});\n");
            }
            foreach (var p in (theme["fonts"] as JObject ?? new JObject()).Properties())
            {
                var fam = (string)p.Value["family"];
                if (!string.IsNullOrEmpty(fam)) sb.Append($"  --pk-{Kebab(p.Name)}: resource(\"Fonts/{fam.Replace("\"", "")} SDF\");   /* {fam} */\n");
            }
            foreach (var p in (theme["radius"] as JObject ?? new JObject()).Properties())
            {
                var v = Num(p.Value, double.NaN);
                if (!double.IsNaN(v)) sb.Append($"  --pk-radius-{Kebab(p.Name)}: {F(v >= 999 ? 9999 : v)}px;\n");
            }
            foreach (var p in (theme["shadows"] as JObject ?? new JObject()).Properties())
            {
                var l = (p.Value as JArray)?.FirstOrDefault();
                if (l == null) continue;
                var c = (string)l["color"] ?? "";
                var rgb = HexRgb(c.StartsWith("#") ? c : (string)colors[c]);
                var name = p.Name == "md" ? "shadow" : "shadow-" + Kebab(p.Name);
                if (rgb != null)
                {
                    sb.Append($"  --pk-{name}-color: rgba({rgb[0]}, {rgb[1]}, {rgb[2]}, {F(Num(l["alpha"], 1))});\n");
                    sb.Append($"  --pk-{name}-y: {F(Num(l["y"]))}px;\n");
                }
            }
            sb.Append("}\n");
            return sb.ToString();
        }

        // ---------------- 배치 → HUD.uss · HUD.uxml ----------------
        /// <summary>한 갈래의 실제 자리 = defaults.pc ← defaults[갈래] ← overrides.pc(휴대폰 갈래만) ← overrides[갈래] (parts.js resolvePlace 와 같다)</summary>
        public static JObject ResolvePlace(JObject layout, string el, string profile)
        {
            var o = new JObject();
            void Merge(JToken t) { if (t is JObject j) foreach (var p in j.Properties()) o[p.Name] = p.Value.DeepClone(); }
            var d = layout["defaults"]?[el];
            Merge(d?["pc"]);
            if (profile != "pc") { Merge(d?[profile]); Merge(layout["overrides"]?["pc"]?[el]); }
            Merge(layout["overrides"]?[profile]?[el]);
            return o;
        }

        public static List<(string k, string v)> PlaceUss(JObject p)
        {
            var r = new List<(string, string)>();
            if (p["visible"]?.Type == JTokenType.Boolean && !p["visible"].Value<bool>()) { r.Add(("display", "none")); return r; }
            var a = (string)p["anchor"] ?? "top-left";
            if (!Anchors.Contains(a)) a = "top-left";
            string v, hz;
            if (a == "center") { v = "center"; hz = "center"; }
            else if (a.Contains("-")) { var s = a.Split('-'); v = s[0]; hz = s[1]; }
            else if (a == "top" || a == "bottom") { v = a; hz = "center"; }
            else { v = "center"; hz = a; }
            double x = Num(p["x"]), y = Num(p["y"]), sc = Num(p["scale"], 1);
            if (sc == 0) sc = 1;
            var s2 = new Dictionary<string, string>
            {
                ["display"] = "flex", ["position"] = "absolute", ["left"] = "auto", ["right"] = "auto", ["top"] = "auto", ["bottom"] = "auto",
                ["margin-left"] = "0", ["margin-top"] = "0",
            };
            if (hz == "left") s2["left"] = $"{F(x)}px"; else if (hz == "right") s2["right"] = $"{F(x)}px"; else { s2["left"] = "50%"; s2["margin-left"] = $"{F(x)}px"; }
            if (v == "top") s2["top"] = $"{F(y)}px"; else if (v == "bottom") s2["bottom"] = $"{F(y)}px"; else { s2["top"] = "50%"; s2["margin-top"] = $"{F(y)}px"; }
            s2["translate"] = $"{(hz == "center" ? "-50%" : "0")} {(v == "center" ? "-50%" : "0")}";
            s2["scale"] = $"{F(sc)} {F(sc)}";
            s2["transform-origin"] = $"{(hz == "center" ? "center" : hz)} {(v == "center" ? "center" : v)}";
            foreach (var kv in s2) r.Add((kv.Key, kv.Value));
            return r;
        }

        static string Block(string sel, IEnumerable<(string k, string v)> props) =>
            $"{sel} {{\n{string.Concat(props.Select(p => $"  {p.k}: {p.v};\n"))}}}";

        public static string HudUss(JObject layout)
        {
            var parts = new List<string>
            {
                $"/* 세렌디피티 HUD 자리 (assets/ui/layout.json v{layout["version"] ?? 0}) — PogeunUiImporter 가 만듦. 갈래 클래스는 루트(#pk-root)에 C# 가 붙인다 */",
                Block("#pk-root", new[] { ("position", "absolute"), ("left", "0"), ("top", "0"), ("right", "0"), ("bottom", "0"), ("-unity-font-definition", "var(--pk-body)"), ("color", "var(--pk-ink)") }),
            };
            foreach (var prof in Profiles)
                foreach (var (el, _) in Elements)
                {
                    var place = ResolvePlace(layout, el, prof);
                    if (!place.HasValues) continue;
                    var uss = PlaceUss(place);
                    if (prof != "pc" && Same(uss, PlaceUss(ResolvePlace(layout, el, "pc")))) continue;
                    parts.Add(Block(prof == "pc" ? $"#{el}" : $".pk-{prof} #{el}", uss));
                }
            return string.Join("\n\n", parts) + "\n";
        }
        static bool Same(List<(string k, string v)> a, List<(string k, string v)> b) => a.Count == b.Count && a.Zip(b, (x, y) => x == y).All(z => z);

        public static string HudUxml(JObject layout)
        {
            var sb = new StringBuilder();
            sb.Append("<ui:UXML xmlns:ui=\"UnityEngine.UIElements\" xmlns:uie=\"UnityEditor.UIElements\">\n");
            sb.Append("  <!-- 세렌디피티 HUD (PogeunUiImporter 가 만듦). 요소 안 내용(시계 글·도토리 수·단추)은 게임 C# 가 채운다 -->\n");
            sb.Append("  <Style src=\"Theme.uss\" />\n  <Style src=\"HUD.uss\" />\n  <ui:VisualElement name=\"pk-root\" picking-mode=\"Ignore\">\n");
            foreach (var (el, name) in Elements)
            {
                var size = layout["defaults"]?[el]?["pc"]?["size"] as JArray;
                var sz = size != null && size.Count == 2 ? $" style=\"min-width: {F(Num(size[0]))}px; min-height: {F(Num(size[1]))}px;\"" : "";
                sb.Append($"    <ui:VisualElement name=\"{el}\" class=\"pk-hud-el\"{sz} tooltip=\"{name}\" />\n");
            }
            sb.Append("  </ui:VisualElement>\n</ui:UXML>\n");
            return sb.ToString();
        }

        /// <summary>화면 크기 → 갈래 클래스 (웹 미디어 쿼리와 같은 경계). 게임 쪽 HUD 스크립트가 해상도가 바뀔 때 부른다</summary>
        public static string ProfileOf(float w, float h, float dpiScale = 1f)
        {
            float cw = w / dpiScale, ch = h / dpiScale;
            if (ch >= cw && cw <= 600) return "portrait";
            if (cw > ch && ch <= 560) return "landscape";
            return "pc";
        }

        // ---------------- 문구 → Strings.csv ----------------
        static string Cell(string v) => v.IndexOfAny(new[] { '"', ',', '\n' }) >= 0 ? $"\"{v.Replace("\"", "\"\"")}\"" : v;
        public static string StringsCsv(JObject file)
        {
            var sb = new StringBuilder("Key,Shared Comments,Korean(ko)\n");
            foreach (var g in (file["groups"] as JObject ?? new JObject()).Properties())
            {
                var gname = (string)g.Value["name"] ?? "";
                foreach (var it in (g.Value["items"] as JObject ?? new JObject()).Properties())
                    sb.Append($"{Cell(it.Name)},{Cell(gname)},{Cell((string)it.Value ?? "")}\n");
            }
            foreach (var it in (file["strings"] as JObject ?? new JObject()).Properties())
                sb.Append($"{Cell(it.Name)},,{Cell((string)it.Value ?? "")}\n");
            return sb.ToString();
        }

        // ---------------- 그림 칸 → Sprite ----------------
        static int ImportSprites(JObject images, string srcDir)
        {
            Directory.CreateDirectory(SpriteDir);
            var copied = new List<(string asset, int slice)>();
            foreach (var p in (images["slots"] as JObject ?? new JObject()).Properties())
            {
                var file = (string)p.Value["file"];
                if (string.IsNullOrEmpty(file)) continue;   // 빈 칸 = 웹처럼 이모지·글자 그대로
                var src = Path.Combine(srcDir, file);
                if (!File.Exists(src)) { Debug.LogWarning($"[Pogeun] 그림이 없어요: {src} (칸 {p.Name})"); continue; }
                var dst = $"{SpriteDir}/{file}";
                File.Copy(src, dst, true);
                copied.Add((dst, (int)Num(p.Value["slice"], 0)));
            }
            AssetDatabase.Refresh();
            foreach (var (asset, slice) in copied)
            {
                if (AssetImporter.GetAtPath(asset) is not TextureImporter ti) continue;
                ti.textureType = TextureImporterType.Sprite;
                ti.spriteImportMode = SpriteImportMode.Single;
                ti.alphaIsTransparency = true;
                ti.mipmapEnabled = false;
                if (slice > 0) ti.spriteBorder = new Vector4(slice, slice, slice, slice);   // 왼·아래·오른·위 → USS -unity-slice-*
                ti.SaveAndReimport();
            }
            return copied.Count;
        }
    }
}
#endif
