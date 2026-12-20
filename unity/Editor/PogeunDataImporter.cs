// ④ JSON 표 가져오기 — 웹 저장소의 데이터 JSON 을 ScriptableObject 로.
//   · 칸을 뽑는 표: 아이템 사전 assets/data/items.json → Items.asset (PogeunItemTable) · 계절 행사 assets/events/events.json → Events.asset (PogeunEventTable)
//   · 통째로 두는 표 (PogeunJsonTable, Root 로 읽음): 규칙 rules · 섬 지도 layout · 밤 · 일지 · 매일 할 거리 · 섬 별점 · 대회 · 투어
// 표는 웹 편집기(요소 편집기 · 스토리 편집기)가 계속 만든다 — "요소 반영" 뒤 이 메뉴를 다시 누르면 따라온다 (P49 결론: 편집기는 웹에 남는다).
// JSON 은 Newtonsoft 로 읽는다 (JsonUtility 는 설명 칸 · 섞인 모양을 못 읽는다). src/data/*.js 에 남은 JS 표는 PLAN 65 ① 이 JSON 으로 옮긴 뒤 여기 TABLES 에 더한다.
// 결과: Assets/Pogeun/Data/*.asset
// 아직 Unity 프로젝트가 없어 컴파일 확인은 하지 않았다 (2026-12-10).
#if UNITY_EDITOR
using System.IO;
using Newtonsoft.Json;
using Newtonsoft.Json.Linq;
using Pogeun.Data;
using UnityEditor;
using UnityEngine;

namespace Pogeun.EditorTools
{
    public static class PogeunDataImporter
    {
        const string OutDir = PogeunRepo.OutRoot + "/Data";

        /// <summary>통째로 두는 표: (asset 이름, 저장소 안 경로)</summary>
        static readonly (string name, string path)[] Tables =
        {
            ("Rules", "assets/data/rules.json"),
            ("IslandLayout", "assets/island/layout.json"),
            ("Night", "assets/night/night.json"),
            ("Journal", "assets/journal/journal.json"),
            ("Daily", "assets/daily/daily.json"),
            ("Rating", "assets/rating/rating.json"),
            ("Contest", "assets/contest/contest.json"),
            ("Tour", "assets/tour/tour.json"),
        };

        /// <summary>items.json 의 아이템 배열 이름 (나머지 칸은 stack · seasons · times 같은 공용 표 — Items 표의 raw 대신 Rules 처럼 통째로 보려면 ItemsRaw)</summary>
        static readonly string[] ItemArrays = { "fish", "bugs", "fossils", "fruits", "shells", "flowers", "mats", "tools", "furniture", "seeds", "art", "sea", "offshore" };

        [MenuItem("세렌디피티/하나씩/④ 데이터 표 (JSON → ScriptableObject)")]
        public static void ImportMenu()
        {
            var repo = PogeunRepo.Root();
            if (repo != null) Import(repo);
        }

        /// <summary>돌려주는 값: 만든 표 수</summary>
        public static int Import(string repo)
        {
            int n = 0;
            foreach (var (name, path) in Tables)
                if (ImportRaw(repo, name, path)) n++;
            if (ImportRaw(repo, "ItemsRaw", "assets/data/items.json")) n++;   // 공용 표(stack · seasons · times · 장소)까지 보려면
            if (ImportItems(repo)) n++;
            if (ImportEvents(repo)) n++;
            AssetDatabase.SaveAssets();
            Debug.Log($"[Pogeun] 데이터 표 {n}개 → {OutDir}");
            return n;
        }

        static bool ImportRaw(string repo, string name, string rel)
        {
            var file = PogeunRepo.PathOf(repo, rel);
            if (!File.Exists(file)) { Debug.LogWarning($"[Pogeun] 표가 없어요: {rel}"); return false; }
            var t = PogeunRepo.LoadOrCreate<PogeunJsonTable>($"{OutDir}/{name}.asset");
            t.SetJson(rel, File.ReadAllText(file));
            EditorUtility.SetDirty(t);
            return true;
        }

        static bool ImportItems(string repo)
        {
            var j = PogeunRepo.Load(repo, "assets/data/items.json");
            if (j == null) return false;
            var t = PogeunRepo.LoadOrCreate<PogeunItemTable>($"{OutDir}/Items.asset");
            t.version = j.Value<int?>("version") ?? 0;
            t.items.Clear();
            foreach (var cat in ItemArrays)
            {
                if (j[cat] is not JArray arr) continue;
                foreach (var tok in arr)
                {
                    if (tok is not JObject o) continue;
                    t.items.Add(new PogeunItemTable.Item
                    {
                        category = cat,
                        slug = (string)o["slug"] ?? (string)o["kind"],   // 꽃은 kind
                        name = (string)o["name"],
                        emoji = (string)o["emoji"],
                        price = o.Value<int?>("price") ?? 0,
                        buy = o.Value<int?>("buy") ?? 0,
                        code = (string)o["code"],
                        place = (string)o["place"],
                        time = (string)o["time"],
                        season = (string)o["season"],
                        rare = o.Value<bool?>("rare") ?? false,
                        desc = (string)o["desc"],
                        raw = o.ToString(Formatting.None),
                    });
                }
            }
            EditorUtility.SetDirty(t);
            return true;
        }

        static bool ImportEvents(string repo)
        {
            var j = PogeunRepo.Load(repo, "assets/events/events.json");
            if (j == null) return false;
            var t = PogeunRepo.LoadOrCreate<PogeunEventTable>($"{OutDir}/Events.asset");
            t.version = j.Value<int?>("version") ?? 0;
            t.decisions = j["decisions"]?.ToString(Formatting.None) ?? "";
            t.events.Clear();
            foreach (var tok in (j["list"] as JArray) ?? new JArray())
            {
                if (tok is not JObject o) continue;
                var hours = o["hours"] as JArray;
                t.events.Add(new PogeunEventTable.SeasonEvent
                {
                    id = (string)o["id"], slug = (string)o["slug"], name = (string)o["name"], emoji = (string)o["emoji"],
                    season = (string)o["season"],
                    startMonth = o["start"]?.Value<int?>("month") ?? 0,
                    startDay = o["start"]?.Value<int?>("day") ?? 0,
                    hourFrom = hours != null && hours.Count > 0 ? (int)hours[0] : 0,
                    hourTo = hours != null && hours.Count > 1 ? (int)hours[1] : 0,
                    place = (string)o["place"], host = (string)o["host"],
                    raw = o.ToString(Formatting.None),
                });
            }
            EditorUtility.SetDirty(t);
            return true;
        }
    }
}
#endif
