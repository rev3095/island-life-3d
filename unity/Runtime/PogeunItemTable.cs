// 아이템 사전 (assets/data/items.json) 을 칸으로 뽑은 ScriptableObject. 가져오기: unity/Editor/PogeunDataImporter.cs.
// 웹 원본 칸 모양은 docs/notes/m6-p5-mapdata.md — 여기엔 자주 쓰는 칸만 두고, 나머지는 줄마다 raw(JSON 글)로 남긴다.
// 아직 Unity 프로젝트가 없어 컴파일 확인은 하지 않았다 (2026-12-10).
using System;
using System.Collections.Generic;
using UnityEngine;

namespace Pogeun.Data
{
    [CreateAssetMenu(menuName = "세렌디피티/아이템 표", fileName = "Items")]
    public class PogeunItemTable : ScriptableObject
    {
        [Serializable]
        public class Item
        {
            [Tooltip("분류 — items.json 의 배열 이름 (fish · bugs · fossils · fruits · shells · flowers · mats · tools · furniture · seeds · art · sea · offshore)")]
            public string category;
            [Tooltip("slug (꽃은 kind) — 게임 아이템 id 의 뒤쪽")] public string slug;
            public string name;
            public string emoji;
            [Tooltip("파는 값 (도토리)")] public int price;
            [Tooltip("사는 값 (상점, 0 = 안 팖)")] public int buy;
            [Tooltip("보드 ID (있으면, 예 MA-03 · IC-AR-01)")] public string code;
            [Tooltip("나오는 곳·시간·계절 (이름 — 실제 범위는 표의 seasons·times·fishPlaces)")] public string place, time, season;
            public bool rare;
            [TextArea] public string desc;
            [Tooltip("원본 줄 전체 (위에 없는 칸: colors · shadow · fake …)")] [TextArea] public string raw;
        }

        public int version;
        public List<Item> items = new();

        Dictionary<string, Item> bySlug;

        /// <summary>slug 로 찾기 (분류가 달라도 slug 는 거의 겹치지 않지만, 겹치면 "분류/slug" 로)</summary>
        public Item Find(string key)
        {
            if (bySlug == null)
            {
                bySlug = new Dictionary<string, Item>();
                foreach (var it in items) { bySlug[$"{it.category}/{it.slug}"] = it; bySlug.TryAdd(it.slug, it); }
            }
            return bySlug.TryGetValue(key, out var x) ? x : null;
        }

        void OnValidate() => bySlug = null;
    }
}
