use serde_json::Value;

pub fn p90(values: &[Value]) -> Value {
    let mut numbers: Vec<_> = values.iter().filter(|v| v.is_number()).collect();
    numbers.sort_by(|a, b| a.as_f64().unwrap().total_cmp(&b.as_f64().unwrap()));
    numbers.get(numbers.len() * 9 / 10).copied().cloned().unwrap_or(Value::Null)
}
