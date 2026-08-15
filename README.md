# Task Management API

A REST API backend built with **FastAPI**, **SQLAlchemy** (declarative ORM), and **Pydantic v2**.

## Project structure

```
backend/
├── main.py            # App instance, middleware, CORS, router registration
├── database.py         # Engine/session setup, init_db()
├── models.py            # SQLAlchemy ORM models: User, Project, Task
├── schemas.py            # Pydantic request/response schemas + validators
├── dependencies.py        # get_db() dependency, reused across all routers
├── routes/
│   ├── users.py           # POST/GET /users
│   ├── projects.py         # POST/GET /projects, GET /projects/{id}/statistics
│   └── tasks.py             # Full CRUD for /tasks
├── tests/
│   └── test_api.py           # pytest + httpx TestClient test suite
├── requirements.txt
└── README.md
```

## Setup

```bash
cd backend
python3 -m venv venv
source venv/bin/activate      # on Windows: venv\Scripts\activate
pip install -r requirements.txt
```

## Run

```bash
uvicorn main:app --reload
```

The app creates a local SQLite database file `tasks.db` on startup (via
`init_db()` in the `startup` event) and auto-creates all tables. To point at
a different database, set the `DATABASE_URL` environment variable, e.g.:

```bash
DATABASE_URL=postgresql://user:pass@localhost/taskdb uvicorn main:app --reload
```

## Test

```bash
pytest -v
```

Tests run against an isolated in-memory SQLite database (via a
`get_db` dependency override), so they never touch `tasks.db`.

## Data model

- **users**: `id`, `email` (unique, not null), `name`
- **projects**: `id`, `name` (not null), `description`, `owner_id` → `users.id`
- **tasks**: `id`, `title` (not null), `description`, `status` (not null),
  `priority` (not null, restricted to `low` / `medium` / `high`), `due_date`
  (free-text string — accepts both ISO dates like `"2026-08-20"` and phrases
  like `"next friday"`), `project_id` → `projects.id`

Relationships (`relationship()` + `back_populates` on both sides):
`User.projects` ↔ `Project.owner`, `Project.tasks` ↔ `Task.project`.

## Endpoints

| Method | Path                                        | Status codes    | Notes                         |
|--------|---------------------------------------------|-----------------|-------------------------------|
| POST   | `/api/users`                                | 201, 409, 422   |                               |
| GET    | `/api/users`                                | 200             |                               |
| GET    | `/api/users/{user_id}`                      | 200, 404        |                               |
| POST   | `/api/projects`                             | 201, 400, 422   |                               |
| GET    | `/api/projects`                             | 200             |                               |
| GET    | `/api/projects/{project_id}`                | 200, 404        |                               |
| GET    | `/api/projects/{project_id}/statistics`     | 200, 404        |                               |
| POST   | `/api/tasks`                                | 201, 400, 422   |                               |
| GET    | `/api/tasks`                                | 200             | optional `?sort=priority\|due_date` |
| GET    | `/api/tasks/search`                         | 200, 404, 422   | `?title=<exact>&algo=binary\|linear` |
| GET    | `/api/tasks/{task_id}`                      | 200, 404        |                               |
| PUT    | `/api/tasks/{task_id}`                      | 200, 404, 422   |                               |
| DELETE | `/api/tasks/{task_id}`                      | 200, 404        |                               |

`POST /projects` and `POST /tasks` return `400` if `owner_id` / `project_id`
reference a user/project that doesn't exist (invalid foreign key). `POST
/users` returns `409` on a duplicate email.

## Project statistics endpoint

`GET /projects/{project_id}/statistics` computes counts entirely in SQL —
a join between `projects` and `tasks`, grouped by `tasks.status`, using
`func.count()` / `group_by()`. No task rows are pulled into Python for
counting. Example response:

```json
{
  "project_id": 1,
  "task_count": 5,
  "status_counts": {
    "todo": 2,
    "in_progress": 2,
    "completed": 1
  }
}
```

## Middleware

- **Request logging** (`@app.middleware("http")`): logs `METHOD /path -
  X.XXms` for every request to stdout, and also attaches the timing as an
  `X-Process-Time-Ms` response header.
- **CORS** (`CORSMiddleware`): allows `http://localhost:5500` and
  `http://127.0.0.1:5500`, with explicit `allow_methods` (`GET`, `POST`,
  `PUT`, `DELETE`, `OPTIONS`) and `allow_headers` (`Content-Type`,
  `Authorization`).

## Validation

- `priority` is a `Literal["low", "medium", "high"]` in `schemas.py`, so any
  other value fails Pydantic validation → `422`.
- A `field_validator` on `title` strips whitespace and rejects blank/
  whitespace-only titles → `422`.
- Response models (`TaskResponse`, `ProjectResponse`, `UserResponse`) use
  `ConfigDict(from_attributes=True)` so SQLAlchemy ORM instances serialize
  correctly under Pydantic v2.

---

## Algorithms (`algorithms.py`)

Three classic algorithms are implemented in `algorithms.py` and wired into
live FastAPI endpoints. All operate on **lists of dictionaries** via a `key`
parameter. No Python built-ins (`sorted()`, `.sort()`) are used for the
required sorting.

### insertion_sort

Standard insertion sort. Iterates from the second element; stores the current
record, shifts larger preceding records one position to the right, then inserts
the current record into the correct position. Mutates the list **in place**.

### binary_search

Requires an **already-sorted** list. Maintains `low`, `high`, and `mid`
pointers. Halves the search space on each iteration. Returns the index of a
matching record or **-1** if not found.

### linear_search

Scans records from index 0 to the end. Returns the index of the **first**
matching record or **-1** if absent.

### Return contracts

```
binary_search  → index (int) or -1 (not found)
linear_search  → index (int) or -1 (not found)
insertion_sort → mutates list in place, no return value
```

### Complexity

| Algorithm      | Best Case | Worst Case | Space |
| -------------- | --------- | ---------- | ----- |
| insertion_sort | O(n)      | O(n²)      | O(1)  |
| binary_search  | O(1)      | O(log n)   | O(1)  |
| linear_search  | O(1)      | O(n)       | O(1)  |

All three algorithms operate in **O(1) extra space** (in-place / pointer-only).

---

## Algorithm-backed Endpoints

### `GET /api/tasks?sort=priority`

Fetches all tasks from the real database, converts them to dicts, maps
priority strings to numeric ranks (`low=1`, `medium=2`, `high=3`), then calls
`insertion_sort(records, "priority_rank")`. No SQL `ORDER BY` is used.
Returns tasks ordered low → medium → high.

Also supports `?sort=due_date`, which sorts by the `due_date` string field
(tasks without a due date sort to the end).

Plain `GET /api/tasks` (no `sort` param) returns tasks in database insertion
order — existing behaviour unchanged.

### `GET /api/tasks/search?title=<exact title>&algo=binary`

Builds an in-memory title index `[{"id": ..., "title": ...}, ...]` from real
database rows. Sorts the index with `insertion_sort`, then calls
`binary_search(index, title, "title")`. Returns the full matching task (HTTP
200) or HTTP 404 if no exact title match exists.

### `GET /api/tasks/search?title=<exact title>&algo=linear`

Same as above but does **not** sort the index first. Calls
`linear_search(index, title, "title")` for a straight left-to-right scan.
Returns HTTP 200 on match, HTTP 404 if absent.

The `algo` parameter defaults to `binary`. Any value other than `binary` or
`linear` returns HTTP 422.

---

## Benchmark Results

Run `python benchmark.py` to reproduce. Results are also saved to
`benchmark_results.txt`.

```
=== 10 tasks ===
Insertion sort comparisons : 25
Binary search comparisons  : 3   (found at index 5)
Linear search comparisons  : 9   (found at index 8)

=== 500 tasks ===
Insertion sort comparisons : 41,527
Binary search comparisons  : 8   (found at index 250)
Linear search comparisons  : 16  (found at index 15)

=== 3000 tasks ===
Insertion sort comparisons : 1,532,098
Binary search comparisons  : 11  (found at index 1500)
Linear search comparisons  : 924 (found at index 923)
```

*(Synthetic task-shaped data, fixed seed 42, measured on 2026-08-12.)*

### Analysis

The benchmark numbers make a strong case for paying the one-time sorting cost
upfront. At 500 tasks, insertion sort costs 41,527 comparisons to build a
sorted index — but once sorted, binary search finds any title in just 8
comparisons. A typical TaskFlow user may sort or filter their list dozens of
times during a workday while adding or renaming tasks only occasionally, so
that 41,527-comparison sort investment pays back almost immediately. At 3,000
tasks the contrast sharpens further: sorting costs 1,532,098 comparisons, but
each subsequent binary search costs only 11 — roughly 140,000× cheaper per
lookup. Linear search is faster than binary search at small sizes (3 → 9 at
n=10) because it benefits from lucky early hits on unsorted data, but it does
not scale: at 3,000 tasks it needed 924 comparisons for the same query that
binary search resolved in 11. For a task manager where the dataset is read far
more often than it is written, maintaining a sorted in-memory index and using
binary search is clearly the better long-term strategy.

---

## Automated Checks

```bash
python check_algorithms.py
```

Runs 14 plain-`if/else` checks (no pytest required) covering edge cases for
all six algorithm functions. Expected output: `14 PASS, 0 FAIL`.
