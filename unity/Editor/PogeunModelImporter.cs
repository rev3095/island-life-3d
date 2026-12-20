// ① 모델 가져오기 — 웹 저장소의 .glb 를 Unity 로 복사하고, 재질을 툰 재질로 바꿔 끼운 프리팹을 만든다.
//
// 약속 (docs/CONTRACTS.md 「리소스 교체 약속」 · tools/res-contracts.mjs):
//   · 재질 이름 = 스펙 팔레트 키 (fur · shirt · glow · window …). 색은 스펙 palette 에서, 없으면 .glb 재질 색 그대로.
//   · 이름으로 효과가 정해진다 — 목록은 assets/style/unity-map.json 의 materialNames (웹 src/core/materials.js STYLE_NAMES 와 같고 테스트가 본다).
//     glow(불꽃·반딧불) = 스스로 빛남, glow·window = 밤에 켜짐, window = 창 유리(하이라이트·외곽선 없음) …
//
// 결과: Assets/Pogeun/Models/<분류>/<slug>.glb (원본 복사) →
//       Assets/Pogeun/Materials/<분류>/<slug>/<재질 이름>.mat (툰 재질) →
//       Assets/Pogeun/Prefabs/<분류>/<slug>.prefab (재질을 바꿔 끼운 프리팹 — 게임은 이것을 쓴다)
// 필요: glTFast (com.unity.cloud.gltfast) — .glb 를 GameObject 로 가져온다. 툰 셰이더 "Pogeun/Toon" 이 아직 없으면 URP Simple Lit 로 만든다
//       (셰이더를 만든 뒤 다시 돌리면 재질의 셰이더만 바뀐다, 색·표시는 그대로).
// 아직 Unity 프로젝트가 없어 컴파일 확인은 하지 않았다 (2026-12-10).
#if UNITY_EDITOR
using System.Collections.Generic;
using System.IO;
using System.Linq;
using Newtonsoft.Json.Linq;
using UnityEditor;
using UnityEngine;

namespace Pogeun.EditorTools
{
    public static class PogeunModelImporter
    {
        /// <summary>분류 · 모델 폴더 · 스펙 폴더 (저장소 안 경로). 붙박이 가구는 furniture 안 fixtures</summary>
        static readonly (string cat, string models, string specs)[] Categories =
        {
            ("characters", "assets/models", "assets/specs"),
            ("env", "assets/env/models", "assets/env/specs"),
            ("furniture", "assets/furniture/models", "assets/furniture/specs"),
            ("fixtures", "assets/furniture/fixtures/models", "assets/furniture/fixtures/specs"),
            ("items", "assets/items/models", "assets/items/specs"),
            ("clothes", "assets/clothes/models", "assets/clothes/specs"),
        };

        /// <summary>툰 셰이더 이름 (셰이더는 docs/SHADERS.md 「Unity 값 이름 표」의 전역 값을 읽는다 — 아직 만들지 않음)</summary>
        public const string ToonShader = "Pogeun/Toon";

        /// <summary>재질에 남기는 표시 태그 — 셰이더에 그 속성이 없어도 태그는 저장된다 (나중에 스크립트가 찾을 때)</summary>
        public const string FlagTag = "PogeunFlags";

        [MenuItem("세렌디피티/하나씩/① 모델 (툰 재질)")]
        public static void ImportMenu()
        {
            var repo = PogeunRepo.Root();
            if (repo != null) Import(repo);
        }

        /// <summary>돌려주는 값: 만든 프리팹 수</summary>
        public static int Import(string repo)
        {
            var names = NameRules.Load(repo);
            var shader = Shader.Find(ToonShader) ?? Shader.Find("Universal Render Pipeline/Simple Lit") ?? Shader.Find("Standard");
            if (shader.name != ToonShader) Debug.LogWarning($"[Pogeun] 셰이더 {ToonShader} 가 아직 없어 {shader.name} 로 만들어요 — 만든 뒤 다시 가져오면 바뀝니다");

            // 1) .glb 복사 (바뀐 것만) — 복사하는 동안은 가져오기를 미뤄 한 번에
            var jobs = new List<(string cat, string slug, string glb, JObject spec)>();
            AssetDatabase.StartAssetEditing();
            try
            {
                foreach (var (cat, models, specs) in Categories)
                {
                    var dir = PogeunRepo.PathOf(repo, models);
                    if (!Directory.Exists(dir)) continue;
                    foreach (var src in Directory.GetFiles(dir, "*.glb"))
                    {
                        var slug = Path.GetFileNameWithoutExtension(src);
                        var dst = $"{PogeunRepo.OutRoot}/Models/{cat}/{slug}.glb";
                        PogeunRepo.CopyIfChanged(src, dst);
                        jobs.Add((cat, slug, dst, PogeunRepo.Load(repo, $"{specs}/{slug}.json")));
                    }
                }
            }
            finally { AssetDatabase.StopAssetEditing(); }
            AssetDatabase.Refresh();

            // 2) 프리팹마다 재질 바꿔 끼우기
            int done = 0, missing = 0;
            for (int i = 0; i < jobs.Count; i++)
            {
                var (cat, slug, glb, spec) = jobs[i];
                if (EditorUtility.DisplayCancelableProgressBar("세렌디피티 › 모델", $"{cat}/{slug}", (float)i / jobs.Count)) break;
                var model = AssetDatabase.LoadAssetAtPath<GameObject>(glb);
                if (model == null) { missing++; continue; }   // glTFast 가 없거나 가져오기 실패
                MakePrefab(cat, slug, model, spec, names, shader);
                done++;
            }
            EditorUtility.ClearProgressBar();
            AssetDatabase.SaveAssets();
            if (missing > 0) Debug.LogWarning($"[Pogeun] .glb {missing}개를 GameObject 로 못 읽었어요 — Package Manager 에서 glTFast(com.unity.cloud.gltfast)를 넣었는지 봐 주세요");
            Debug.Log($"[Pogeun] 모델 {done}개 → {PogeunRepo.OutRoot}/Prefabs");
            return done;
        }

        static void MakePrefab(string cat, string slug, GameObject model, JObject spec, NameRules names, Shader shader)
        {
            var palette = spec?["palette"] as JObject;
            // 스펙이 더 빼라고 한 이름 (spec.style.noOutline) — 웹 applyToonStyle 과 같게
            var extraNoOutline = new HashSet<string>((spec?["style"]?["noOutline"] as JArray)?.Select(t => (string)t) ?? Enumerable.Empty<string>());
            var matDir = $"{PogeunRepo.OutRoot}/Materials/{cat}/{slug}";
            var made = new Dictionary<string, Material>();

            var inst = (GameObject)PrefabUtility.InstantiatePrefab(model);
            try
            {
                foreach (var r in inst.GetComponentsInChildren<Renderer>(true))   // MeshRenderer · SkinnedMeshRenderer 모두
                {
                    var mats = r.sharedMaterials;
                    for (int k = 0; k < mats.Length; k++)
                    {
                        var src = mats[k];
                        if (src == null) continue;
                        var name = CleanName(src.name);
                        if (!made.TryGetValue(name, out var m))
                        {
                            var color = palette?[name] != null ? PogeunRepo.Hex((string)palette[name]) : BaseColorOf(src);
                            m = ToonMaterial($"{matDir}/{name}.mat", name, color, names, extraNoOutline.Contains(name), shader);
                            made[name] = m;
                        }
                        mats[k] = m;
                    }
                    r.sharedMaterials = mats;
                }
                PogeunRepo.EnsureFolder($"{PogeunRepo.OutRoot}/Prefabs/{cat}");
                PrefabUtility.SaveAsPrefabAsset(inst, $"{PogeunRepo.OutRoot}/Prefabs/{cat}/{slug}.prefab");
            }
            finally { Object.DestroyImmediate(inst); }
        }

        /// <summary>툰 재질 하나 만들기(또는 고치기). 색 · 효과 키워드 · 표시 값 · 표시 태그</summary>
        public static Material ToonMaterial(string path, string name, Color color, NameRules names, bool forceNoOutline, Shader shader)
        {
            PogeunRepo.EnsureFolder(Path.GetDirectoryName(path).Replace('\\', '/'));
            var m = AssetDatabase.LoadAssetAtPath<Material>(path);
            if (m == null) { m = new Material(shader) { name = name }; AssetDatabase.CreateAsset(m, path); }
            else m.shader = shader;

            m.SetColor("_BaseColor", color);   // URP
            m.SetColor("_Color", color);       // 기본 셰이더 · 우리 툰 셰이더도 같은 이름을 받게 둔다

            var flags = names.FlagsOf(name);
            if (forceNoOutline && !flags.Contains("noOutline")) flags.Add("noOutline");
            foreach (var (group, keyword, prop) in names.Unity)
            {
                bool on = flags.Contains(group);
                if (keyword != null) { if (on) m.EnableKeyword(keyword); else m.DisableKeyword(keyword); }
                if (prop != null) m.SetFloat(prop, on ? 1f : 0f);
            }
            m.SetFloat("_StyleClass", names.StyleClass(name));   // 0 없음 · 1 바람 · 2 물결 · 3 하이라이트 (웹 styleClass)
            m.SetOverrideTag(FlagTag, string.Join(",", flags));   // 예: "glow,night,noAO,noOutline,noSnow"
            EditorUtility.SetDirty(m);
            return m;
        }

        /// <summary>glTFast 는 재질 이름 뒤에 " (Instance)" 같은 꼬리를 붙이지 않지만, 혹시 붙은 것은 뗀다</summary>
        static string CleanName(string n)
        {
            n = n.Replace(" (Instance)", "");
            var dot = n.LastIndexOf('.');   // Blender 가 겹친 이름에 붙이는 ".001"
            return dot > 0 && n.Length - dot == 4 && char.IsDigit(n[n.Length - 1]) ? n.Substring(0, dot) : n;
        }

        /// <summary>가져온 재질의 바탕색 (glTFast: baseColorFactor, URP: _BaseColor, 기본: _Color)</summary>
        static Color BaseColorOf(Material m)
        {
            foreach (var p in new[] { "baseColorFactor", "_BaseColor", "_Color" })
                if (m.HasProperty(p)) return m.GetColor(p);
            return Color.white;
        }

        /// <summary>assets/style/unity-map.json 의 materialNames — 재질 이름 → 효과 묶음</summary>
        public class NameRules
        {
            readonly Dictionary<string, HashSet<string>> groups = new();
            /// <summary>(묶음 이름, 키워드 또는 null, 표시 float 속성 또는 null)</summary>
            public readonly List<(string group, string keyword, string prop)> Unity = new();
            readonly Dictionary<string, int> styleClass = new();

            public static NameRules Load(string repo)
            {
                var r = new NameRules();
                var mn = PogeunRepo.Load(repo, "assets/style/unity-map.json")?["materialNames"] as JObject;
                if (mn == null) { Debug.LogWarning("[Pogeun] assets/style/unity-map.json 이 없어 재질 효과 표시 없이 만들어요"); return r; }
                foreach (var p in mn.Properties())
                    if (p.Value is JArray arr) r.groups[p.Name] = new HashSet<string>(arr.Select(t => (string)t));
                foreach (var p in ((JObject)mn["unity"]).Properties())
                {
                    r.Unity.Add((p.Name, (string)p.Value["keyword"], (string)p.Value["float"]));
                    if (p.Value["styleClass"] != null) r.styleClass[p.Name] = (int)p.Value["styleClass"];
                }
                return r;
            }

            /// <summary>그 이름이 든 묶음 목록 (예 "window" → spec · noAO · noSnow · noOutline · night · window)</summary>
            public List<string> FlagsOf(string name) => groups.Where(g => g.Value.Contains(name)).Select(g => g.Key).ToList();

            /// <summary>웹 styleClass 와 같은 차례: 바람 → 물결 → 하이라이트</summary>
            public int StyleClass(string name)
            {
                foreach (var g in new[] { "wind", "water", "spec" })
                    if (groups.TryGetValue(g, out var s) && s.Contains(name)) return styleClass.TryGetValue(g, out var c) ? c : 0;
                return 0;
            }
        }
    }
}
#endif
