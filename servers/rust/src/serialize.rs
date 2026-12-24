use crate::db::Hint;
use crate::query::{
    Ctx, Target,
    builder::{Reader, with_conditions},
};
use crate::{ColumnType, Relation, RelationKind, TableError};
use chrono::NaiveDateTime;
use indexmap::{IndexMap, IndexSet};
use sea_query::{Alias, Expr, ExprTrait, NullOrdering, Order, SelectStatement};
use serde_json::{Map, Value};
pub(crate) fn hint_for(kind: ColumnType) -> Hint {
    match kind {
        ColumnType::Integer => Hint::Integer,
        ColumnType::Number => Hint::Auto,
        ColumnType::Text | ColumnType::Enum => Hint::Text,
        ColumnType::Boolean => Hint::Bool,
        ColumnType::Date => Hint::Date,
        ColumnType::DateTime => Hint::DateTime,
    }
}

/// 자식을 읽는 쿼리 하나에 묶는 부모 키 수 — Python · Node · Java 와 같다.
const KEY_BATCH: usize = 500;

/// 응답 칸 하나를 어디서 채우는가.
enum Slot<'a> {
    Column(String),
    ManyToOne(&'a Relation),
    OneToMany { relation: String, key: usize },
    Plain(String),
}

fn add(select: &mut SelectStatement, hints: &mut Vec<Hint>, expr: Expr, hint: Hint) -> usize {
    let index = hints.len();
    select.expr_as(expr, Alias::new(format!("c{index}")));
    hints.push(hint);
    index
}

fn add_relation(select: &mut SelectStatement, hints: &mut Vec<Hint>, relation: &Relation) -> usize {
    let present = add(select, hints, Ctx::col(&relation.name, &relation.remote_key), Hint::Auto);
    for (name, kind) in &relation.columns {
        add(select, hints, Ctx::col(&relation.name, name), hint_for(*kind));
    }
    present
}

fn relation_value(row: &mut [Value], start: usize, relation: &Relation) -> Value {
    if row[start].is_null() {
        return Value::Null;
    }
    Value::Object(
        relation.columns.iter().enumerate().map(|(i, (name, _))| (name.clone(), row[start + i + 1].take())).collect(),
    )
}

pub(crate) async fn fetch_rows(
    db: &mut Reader<'_>,
    ctx: &Ctx<'_>,
    conditions: &[Expr],
    order: &[(Expr, bool)],
    offset: u64,
    limit: Option<u64>,
) -> Result<Vec<Map<String, Value>>, TableError> {
    let table = ctx.table;
    let many_to_one: Vec<&str> =
        table.root_relations().filter(|r| r.kind == RelationKind::ManyToOne).map(|r| r.name.as_str()).collect();
    let mut select = ctx.select_from(&many_to_one);
    let mut hints: Vec<Hint> = Vec::new();
    let mut slots: Vec<(usize, Slot)> = Vec::new();
    for column in table.columns.iter().filter(|c| c.exposed) {
        let index = add(&mut select, &mut hints, ctx.root(&column.name), hint_for(column.kind));
        slots.push((index, Slot::Column(column.name.clone())));
    }
    for relation in table.root_relations() {
        match relation.kind {
            RelationKind::ManyToOne => {
                let present = add_relation(&mut select, &mut hints, relation);
                slots.push((present, Slot::ManyToOne(relation)));
            }
            RelationKind::OneToMany => {
                let kind = table.find_column(&relation.local_key).map(|c| c.kind).unwrap_or(ColumnType::Integer);
                let key = add(&mut select, &mut hints, ctx.root(&relation.local_key), hint_for(kind));
                slots.push((key, Slot::OneToMany { relation: relation.name.clone(), key }));
            }
        }
    }
    let mut extras: Vec<(String, Expr, Hint)> = Vec::new();
    let mut resolver = Ctx::new(table, ctx.dialect);
    for computed in &table.computed {
        if let Some(Target::Scalar(scalar)) = resolver.resolve(&computed.name) {
            extras.push((computed.name.clone(), scalar.expr, hint_for(computed.kind)));
        }
    }
    for (alias, vc) in &ctx.vcs {
        let hint = match vc.column_type() {
            ColumnType::Boolean => Hint::Bool,
            ColumnType::Text => Hint::Text,
            _ => Hint::Auto,
        };
        extras.push((alias.clone(), vc.expr.clone(), hint));
    }
    let mut named: Vec<(Expr, Expr)> = Vec::new();
    for (name, expr, hint) in extras {
        named.push((expr.clone(), Expr::col(Alias::new(format!("c{}", hints.len())))));
        let index = add(&mut select, &mut hints, expr, hint);
        slots.push((index, Slot::Plain(name)));
    }
    let sort = |select: &mut SelectStatement, order: &[(Expr, bool)]| {
        for (expr, desc) in order {
            let order = if *desc { Order::Desc } else { Order::Asc };
            select.order_by_expr_with_nulls(expr.clone(), order, NullOrdering::Last);
        }
    };
    if let Some(limit) = limit
        && !many_to_one.is_empty()
        && ctx.joins.is_empty()
    {
        // 조건 · 정렬 · 식 열이 N:1 을 보지 않으면 쪽의 기본 키부터 고르고 그 행에만 붙인다. 정렬하는 동안 키만 들고 있어 뒤쪽 쪽도 싸다.
        let mut page = with_conditions(ctx.select_from(&[]), conditions);
        page.expr(ctx.root(&table.primary_key)).limit(limit).offset(offset);
        sort(&mut page, order);
        select.and_where(ctx.root(&table.primary_key).in_subquery(page));
        // 식 열은 고른 이름으로 정렬한다 — 식을 한 번 더 쓰면 묶는 값이 SQLite 의 끝(32,766개)을 넘을 수 있다
        let by_name = |(expr, desc): &(Expr, bool)| {
            (named.iter().find(|(e, _)| e == expr).map_or(expr, |(_, name)| name).clone(), *desc)
        };
        sort(&mut select, &order.iter().map(by_name).collect::<Vec<_>>());
    } else {
        select = with_conditions(select, conditions);
        sort(&mut select, order);
        if let Some(limit) = limit {
            select.limit(limit).offset(offset);
        }
    }
    let rows = db.fetch(&select, &hints).await?;

    // 1:N 자식 목록 — 살아 있는 자식만, 부모마다 한 번이 아니라 관계마다 한 번 읽는다
    let mut children: IndexMap<usize, IndexMap<String, (Vec<Value>, usize)>> = IndexMap::new();
    for (_, slot) in &slots {
        let Slot::OneToMany { relation: name, key } = slot else { continue };
        let relation = table.find_relation(name).expect("선언된 관계");
        let mut grouped: IndexMap<String, (Vec<Value>, usize)> = IndexMap::new();
        if !rows.is_empty() {
            let key_kind = table.find_column(&relation.local_key).map(|c| c.kind).unwrap_or(ColumnType::Integer);
            let mut child = ctx.child_select(relation);
            child.expr(Ctx::col(&relation.name, &relation.remote_key));
            let mut child_hints = vec![hint_for(key_kind)];
            for (name, kind) in &relation.columns {
                child.expr(Ctx::col(&relation.name, name));
                child_hints.push(hint_for(*kind));
            }
            let mut nested = Vec::new();
            for (field, target) in table.child_relations(name) {
                let start = add_relation(&mut child, &mut child_hints, target);
                nested.push((field, start, target));
            }
            if let Some(order) = relation.order_column() {
                child.order_by_expr(Ctx::col(&relation.name, order), Order::Asc);
            }
            // 부모를 전부 읽을 때는 자식도 전부 읽는다. 아니면 키를 나눠 묶는다 — 한 쿼리의 바인드는
            // SQLite 32,766개, PostgreSQL 65,535개가 끝이다.
            let batches: Vec<SelectStatement> = if limit.is_none() && conditions.is_empty() {
                vec![child]
            } else {
                let keys: IndexSet<_> = rows.iter().map(|row| &row[*key]).filter(|k| !k.is_null()).collect();
                let bound: Vec<_> = keys.into_iter().filter_map(|k| ctx.bind(key_kind, k).ok().flatten()).collect();
                let with_keys = |keys: &[_]| {
                    let foreign_key = Ctx::col(&relation.name, &relation.remote_key);
                    child.clone().and_where(foreign_key.is_in(keys.iter().cloned())).to_owned()
                };
                bound.chunks(KEY_BATCH).map(with_keys).collect()
            };
            for batch in batches {
                for mut row in db.fetch(&batch, &child_hints).await? {
                    let mut item = Map::new();
                    for (i, (name, _)) in relation.columns.iter().enumerate() {
                        item.insert(name.clone(), row[i + 1].take());
                    }
                    for (field, start, target) in &nested {
                        item.insert((*field).into(), relation_value(&mut row, *start, target));
                    }
                    grouped.entry(row[0].to_string()).or_default().0.push(Value::Object(item));
                }
            }
        }
        // 키가 같은 부모는 자식을 함께 쓴다 — 마지막 부모만 옮겨 받도록 남은 부모 수를 센다
        for row in &rows {
            if let Some((_, parents)) = grouped.get_mut(&row[*key].to_string()) {
                *parents += 1;
            }
        }
        children.insert(*key, grouped);
    }

    Ok(rows
        .into_iter()
        .map(|mut row| {
            let mut out = Map::new();
            for (index, slot) in &slots {
                match slot {
                    Slot::Column(name) | Slot::Plain(name) => {
                        out.insert(name.clone(), row[*index].take());
                    }
                    Slot::ManyToOne(relation) => {
                        out.insert(relation.name.clone(), relation_value(&mut row, *index, relation));
                    }
                    Slot::OneToMany { relation, key } => {
                        let items = match children[key].get_mut(&row[*key].to_string()) {
                            Some((items, 1)) => std::mem::take(items),
                            Some((items, parents)) => {
                                *parents -= 1;
                                items.clone()
                            }
                            None => Vec::new(),
                        };
                        out.insert(relation.clone(), Value::Array(items));
                    }
                }
            }
            out
        })
        .collect())
}

/// 응답 · 피벗의 시각 꼴 — pydantic 과 같은 `YYYY-MM-DDTHH:MM:SS[.ffffff]`.
pub(crate) fn format_datetime(value: &NaiveDateTime) -> String {
    let micros = value.and_utc().timestamp_subsec_micros();
    if micros == 0 {
        value.format("%Y-%m-%dT%H:%M:%S").to_string()
    } else {
        format!("{}.{:06}", value.format("%Y-%m-%dT%H:%M:%S"), micros)
    }
}
