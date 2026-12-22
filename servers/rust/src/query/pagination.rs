use crate::{GroupExpansion, PAGE_SIZE_ALL, Pagination};

pub(super) fn page_bounds(pagination: Pagination, expansion: Option<&GroupExpansion>) -> (u64, Option<u64>) {
    if let Some(group) = expansion {
        (group.offset, Some(group.limit))
    } else if pagination.page_size >= PAGE_SIZE_ALL {
        (0, None)
    } else {
        (pagination.page_index * pagination.page_size, Some(pagination.page_size))
    }
}
