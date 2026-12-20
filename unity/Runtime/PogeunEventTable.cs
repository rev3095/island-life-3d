// 계절 행사 표 (assets/events/events.json 의 list) 를 칸으로 뽑은 ScriptableObject. 가져오기: unity/Editor/PogeunDataImporter.cs.
// 날짜 계산(정한 날부터 7일 · 해 넘김 · 섬 축제 날 17시 끊김)은 웹 src/gameplay/events/calendar.js 를 C# 로 옮길 때 이 값을 쓴다.
// 아직 Unity 프로젝트가 없어 컴파일 확인은 하지 않았다 (2026-12-10).
using System;
using System.Collections.Generic;
using UnityEngine;

namespace Pogeun.Data
{
    [CreateAssetMenu(menuName = "세렌디피티/행사 표", fileName = "Events")]
    public class PogeunEventTable : ScriptableObject
    {
        [Serializable]
        public class SeasonEvent
        {
            [Tooltip("보드 ID (EV-01 …)")] public string id;
            public string slug, name, emoji;
            [Tooltip("spring · summer · autumn · winter")] public string season;
            [Tooltip("시작 날짜 (그날부터 7일)")] public int startMonth, startDay;
            [Tooltip("여는 시각 — 게임 하루 시각 5~29 (29 = 다음 날 새벽 5시)")] public int hourFrom, hourTo;
            [Tooltip("자리 이름 (plaza · beach …) · 주인공 주민 slug")] public string place, host;
            [Tooltip("원본 줄 전체 (할 일 todo · 보상 · 에셋 목록)")] [TextArea] public string raw;
        }

        public int version;
        [Tooltip("보드 결정 (D74–D85) — 원본 decisions 를 JSON 글로")] [TextArea] public string decisions;
        public List<SeasonEvent> events = new();
    }
}
