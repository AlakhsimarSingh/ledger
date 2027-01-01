create table if not exists tx(id uuid primary key default gen_random_uuid(), type text not null check(type in('expense','income')), amount numeric(12,2) not null check(amount>0), category text not null, description text not null default '', date date not null, method text not null default 'UPI');
create table if not exists budgets(category text primary key, amount numeric(12,2) not null);

create table if not exists savings_goals(
  id uuid primary key default gen_random_uuid(),
  name text not null check(length(trim(name)) between 1 and 80),
  target_amount numeric(12,2) not null check(target_amount>0),
  target_date date,
  starting_amount numeric(12,2) not null default 0 check(starting_amount>=0),
  created_at timestamptz not null default now()
);
alter table savings_goals add column if not exists starting_amount numeric(12,2) not null default 0 check(starting_amount>=0);
create table if not exists goal_contributions(
  id uuid primary key default gen_random_uuid(),
  goal_id uuid not null references savings_goals(id) on delete cascade,
  amount numeric(12,2) not null check(amount>0),
  date date not null,
  created_at timestamptz not null default now()
);
create table if not exists payroll_payday_overrides(
  pay_month date primary key check(extract(day from pay_month)=1),
  payday date not null,
  check(payday >= date_trunc('month',pay_month)::date and payday < (date_trunc('month',pay_month) + interval '1 month')::date)
);
create table if not exists recurring_bills(
  id uuid primary key default gen_random_uuid(),
  name text not null check(length(trim(name)) between 1 and 80),
  amount numeric(12,2) not null check(amount>0),
  category text not null,
  method text not null default 'UPI',
  frequency text not null check(frequency in('weekly','monthly','yearly')),
  next_due date not null,
  schedule_day smallint not null check(schedule_day between 1 and 31),
  schedule_month smallint not null check(schedule_month between 1 and 12),
  active boolean not null default true,
  created_at timestamptz not null default now()
);
create table if not exists recurring_bill_payments(
  bill_id uuid not null references recurring_bills(id) on delete cascade,
  due_date date not null,
  paid_date date not null,
  transaction_id uuid not null unique references tx(id),
  primary key(bill_id,due_date)
);

alter table tx enable row level security;
alter table budgets enable row level security;
alter table savings_goals enable row level security;
alter table goal_contributions enable row level security;
alter table payroll_payday_overrides enable row level security;
alter table recurring_bills enable row level security;
alter table recurring_bill_payments enable row level security;

create or replace function public.pay_recurring_bill(p_bill_id uuid, p_due_date date, p_paid_date date)
returns jsonb
language plpgsql
security invoker
set search_path = public, pg_temp
as $$
declare
  v_bill public.recurring_bills%rowtype;
  v_next_due date;
  v_month_start date;
  v_last_day date;
  v_tx_id uuid := gen_random_uuid();
begin
  select * into v_bill from public.recurring_bills where id = p_bill_id for update;
  if not found then raise exception 'Recurring bill not found'; end if;
  if not v_bill.active then raise exception 'Recurring bill is inactive'; end if;
  if v_bill.next_due <> p_due_date then raise exception 'Bill schedule changed; refresh and try again'; end if;

  insert into public.tx(id,type,amount,category,description,date,method)
  values(v_tx_id,'expense',v_bill.amount,v_bill.category,v_bill.name,p_paid_date,v_bill.method);
  insert into public.recurring_bill_payments(bill_id,due_date,paid_date,transaction_id)
  values(v_bill.id,v_bill.next_due,p_paid_date,v_tx_id);

  if v_bill.frequency = 'weekly' then
    v_next_due := v_bill.next_due + 7;
  elsif v_bill.frequency = 'monthly' then
    v_month_start := (date_trunc('month', v_bill.next_due) + interval '1 month')::date;
    v_last_day := (v_month_start + interval '1 month' - interval '1 day')::date;
    v_next_due := v_month_start + least(v_bill.schedule_day, extract(day from v_last_day)::integer) - 1;
  else
    v_month_start := make_date(extract(year from v_bill.next_due)::integer + 1, v_bill.schedule_month, 1);
    v_last_day := (v_month_start + interval '1 month' - interval '1 day')::date;
    v_next_due := v_month_start + least(v_bill.schedule_day, extract(day from v_last_day)::integer) - 1;
  end if;
  update public.recurring_bills set next_due = v_next_due where id = v_bill.id;

  return jsonb_build_object('transaction_id',v_tx_id,'next_due',v_next_due);
end;
$$;

revoke all on function public.pay_recurring_bill(uuid,date,date) from public;
grant execute on function public.pay_recurring_bill(uuid,date,date) to service_role;
