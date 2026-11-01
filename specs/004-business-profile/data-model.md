# Data Model

## `business_profiles` (new, tenant-owned)

| Column                            | Type                          | Notes                             |
| :-------------------------------- | :---------------------------- | :-------------------------------- |
| `id`                              | uuid                          | Primary key                       |
| `tenant_id`                       | uuid                          | Unique, cascades with tenant      |
| `category`                        | `business_category`, nullable | Null until first save             |
| `category_custom_label`           | varchar(60), nullable         | Required when category is `other` |
| `description`                     | varchar(500), nullable        |                                   |
| `public_phone`, `public_whatsapp` | varchar(20), nullable         | E.164                             |
| `business_email`                  | varchar(255), nullable        | Lowercased                        |
| `website`                         | varchar(2048), nullable       | `http`/`https`                    |
| `governorate_city`                | varchar(120), nullable        |                                   |
| `street_address`                  | varchar(250), nullable        |                                   |
| `map_link`                        | varchar(2048), nullable       | `https`                           |
| `working_hours`                   | jsonb, nullable               | Null means never set              |
| `version`, `hours_version`        | int                           | Start at 1                        |
| `updated_by_user_id`              | uuid, nullable                | Set null when user is deleted     |
| `updated_at`                      | timestamptz                   |                                   |

Display name, default language, and timezone stay on `tenants`.

## Derived

- **Complete** (FR-003): name, category, one of phone/WhatsApp/email, and governorate/city.
- **Hours set** (FR-014): `working_hours` is not null.
- **Team step** (FR-016): another active member or a pending, unexpired invitation.
