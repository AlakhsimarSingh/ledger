create table tx(id uuid primary key default gen_random_uuid(), type text not null check(type in('expense','income')), amount numeric(12,2) not null check(amount>0), category text not null, description text not null default '', date date not null, method text not null default 'UPI');
create table budgets(category text primary key, amount numeric(12,2) not null);
alter table tx enable row level security;
alter table budgets enable row level security;
