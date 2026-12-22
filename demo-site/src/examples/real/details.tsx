type DetailItem = [label: string, value: unknown, unit?: string];

function DetailFields({ title, items }: { title: string; items: DetailItem[] }) {
  return <div>
    <strong style={{ fontSize: 15 }}>{title}</strong>
    <dl style={{
      margin: "8px 0 0", display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 155px), 1fr))",
      gap: "12px 16px", fontVariantNumeric: "tabular-nums",
    }}>
      {items.map(([label, value, unit]) => (
        <div key={label}>
          <dt style={{ fontSize: 13, opacity: 0.8 }}>{label}</dt>
          <dd style={{ margin: 0, fontWeight: 600 }}>
            {typeof value === "number" ? value.toLocaleString("ko-KR", { maximumFractionDigits: 4 }) + (unit ?? "")
              : typeof value === "string" && value ? value : "자료 없음"}
          </dd>
        </div>
      ))}
    </dl>
  </div>;
}

export function rowDetail(name: string) {
  const sales = name === "seoul";
  const complex = name === "complexes";
  const song = name === "hits" || name === "weekly_hits";
  const artist = name === "performers";
  const title = sales ? "거래 상세" : complex ? "단지 상세" : song ? "곡 상세" : artist ? "아티스트 상세" : "순위 상세";
  return {
    size: 48, iconSize: 22,
    render(row: Record<string, unknown>) {
      const building: DetailItem[] = [
        ["단지명", sales ? row.complexName : row.name], ["단지 코드", row.complex],
        ["세대수", row.households, "세대"], ["세대당 주차", row.parking, "대"],
      ];
      const place: DetailItem[] = [["자치구", row.district], ["법정동", row.dong]];
      const music: DetailItem[] = [["곡명", row.title], ["곡 ID", row.song], ["아티스트", row.artist]];
      return <section aria-label={title} data-detail-id={String(row.idx)} style={{
        position: "sticky", left: 16, width: "min(100%, 900px, 100cqw - 88px)", display: "grid",
        gap: 16, padding: 4, textAlign: "left", whiteSpace: "normal", overflowWrap: "anywhere", lineHeight: 1.5,
      }}>
        <div style={{ fontSize: 13 }}>{title} · 행 ID {String(row.idx)}</div>
        {sales ? <>
          <DetailFields title="매매 계약" items={[
            ["건물명", row.name], ...place, ["계약일", row.signed], ["가격", row.price, "만원"],
            ["전용면적", row.area, "㎡"], ["층", row.floor, "층"], ["건축년도", row.built == null ? null : String(row.built)],
          ]} />
          <DetailFields title="단지 정보" items={[
            ["연결 상태", row.matchStatus], ...(row.link ? building : []),
          ]} />
        </> : complex ? <>
          <DetailFields title="단지 정보" items={[...building, ...place]} />
          <DetailFields title="연결된 전체 거래" items={[
            ["거래 건수", row.sales, "건"], ["최저가", row.lowest, "만원"],
            ["중앙값", row.median, "만원"], ["최고가", row.highest, "만원"],
          ]} />
        </> : artist ? <DetailFields title="참여 기록" items={[
          ["아티스트", row.artist], ["고유 곡 수", row.songs, "곡"], ["최고 순위", row.best, "위"],
        ]} /> : <>
          <DetailFields title="곡 정보" items={[
            ...music, name === "agencies" ? ["소속사", row.agency] : ["앨범", row.album],
          ]} />
          <DetailFields title={name === "weekly_hits" || name === "gaon" ? "가온 주간" : "Spotify 한국 일간"}
            items={song ? [
              ["최고 순위", row.best, "위"], ["진입 주수", row.weeks, "주"],
              ...(name === "hits" ? [
                ["관측 일수", row.days, "일"], ["첫 관측", row.first_seen], ["마지막 관측", row.last_seen],
              ] as DetailItem[] : []),
            ] : [
              ["순위", row.position, "위"], name === "gaon" ? ["주차", row.week] : ["관측일", row.observed],
            ]} />
        </>}
      </section>;
    },
  };
}
