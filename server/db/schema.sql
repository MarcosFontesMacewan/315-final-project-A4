--  Enumerations
DO $$ BEGIN CREATE TYPE member_status AS ENUM ('Active', 'Suspended'); EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN CREATE TYPE copy_status AS ENUM ('Available', 'OnLoan', 'Unavailable'); EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN CREATE TYPE request_status AS ENUM ('Pending', 'Approved', 'Denied', 'Cancelled'); EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN CREATE TYPE renewal_status AS ENUM ('Pending', 'Approved', 'Denied'); EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN CREATE TYPE loan_status AS ENUM ('Active', 'Returned'); EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN CREATE TYPE fee_status AS ENUM ('None', 'Unpaid', 'Paid'); EXCEPTION WHEN duplicate_object THEN NULL; END $$;

--  Sequences make the ids: M001, B001, R0001, LN0001, etc.
CREATE SEQUENCE IF NOT EXISTS member_seq START 1;
CREATE SEQUENCE IF NOT EXISTS librarian_seq START 1;
CREATE SEQUENCE IF NOT EXISTS book_seq START 1;
CREATE SEQUENCE IF NOT EXISTS request_seq START 1;
CREATE SEQUENCE IF NOT EXISTS loan_seq START 1;
CREATE SEQUENCE IF NOT EXISTS renewal_seq START 1;

--  Tables
CREATE TABLE IF NOT EXISTS members (
    id TEXT PRIMARY KEY DEFAULT ('M' || lpad(nextval('member_seq')::text, 3, '0')),
    first_name TEXT NOT NULL,
    last_name TEXT NOT NULL,
    email TEXT NOT NULL UNIQUE,
    password_hash TEXT NOT NULL,
    status member_status NOT NULL DEFAULT 'Active',
    suspended_at DATE,
    join_date DATE NOT NULL DEFAULT CURRENT_DATE
);

CREATE TABLE IF NOT EXISTS librarians (
    id TEXT PRIMARY KEY DEFAULT ('L' || lpad(nextval('librarian_seq')::text, 3, '0')),
    username TEXT NOT NULL UNIQUE,
    password_hash TEXT NOT NULL,
    first_name TEXT NOT NULL,
    last_name TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS books (
    id TEXT PRIMARY KEY DEFAULT ('B' || lpad(nextval('book_seq')::text, 3, '0')),
    isbn TEXT NOT NULL UNIQUE,
    title TEXT NOT NULL,
    author TEXT NOT NULL,
    genre TEXT NOT NULL,
    language TEXT NOT NULL,
    publish_date DATE NOT NULL,
    cover_url TEXT
);

CREATE TABLE IF NOT EXISTS copies (
    id TEXT PRIMARY KEY,
    book_id TEXT NOT NULL REFERENCES books(id) ON DELETE CASCADE,
    status copy_status NOT NULL DEFAULT 'Available'
);

CREATE TABLE IF NOT EXISTS loan_requests (
    id TEXT PRIMARY KEY DEFAULT ('R' || lpad(nextval('request_seq')::text, 4, '0')),
    member_id TEXT NOT NULL REFERENCES members(id) ON DELETE RESTRICT,
    book_id TEXT NOT NULL REFERENCES books(id) ON DELETE RESTRICT,
    requested_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    status request_status NOT NULL DEFAULT 'Pending',
    decided_by TEXT REFERENCES librarians(id) ON DELETE RESTRICT,
    decided_at TIMESTAMPTZ
);

CREATE TABLE IF NOT EXISTS loans (
    id TEXT PRIMARY KEY DEFAULT ('LN' || lpad(nextval('loan_seq')::text, 4, '0')),
    member_id TEXT NOT NULL REFERENCES members(id) ON DELETE RESTRICT,
    copy_id TEXT NOT NULL REFERENCES copies(id) ON DELETE RESTRICT,
    request_id TEXT NOT NULL UNIQUE REFERENCES loan_requests(id) ON DELETE RESTRICT,
    loan_date DATE NOT NULL,
    expected_return_date DATE NOT NULL,
    actual_return_date DATE,
    renew_count INTEGER NOT NULL DEFAULT 0 CHECK (renew_count BETWEEN 0 AND 1),
    late_fee INTEGER NOT NULL DEFAULT 0 CHECK (late_fee >= 0),
    fee_status fee_status NOT NULL DEFAULT 'None',
    fee_paid_date DATE,
    status loan_status NOT NULL DEFAULT 'Active'
);

CREATE TABLE IF NOT EXISTS renewal_requests (
    id TEXT PRIMARY KEY DEFAULT ('RN' || lpad(nextval('renewal_seq')::text, 4, '0')),
    loan_id TEXT NOT NULL REFERENCES loans(id) ON DELETE RESTRICT,
    requested_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    status renewal_status NOT NULL DEFAULT 'Pending',
    decided_by TEXT REFERENCES librarians(id) ON DELETE RESTRICT,
    decided_at TIMESTAMPTZ,
    new_return_date DATE NOT NULL
);

--  Business rules
CREATE UNIQUE INDEX IF NOT EXISTS one_pending_request
    ON loan_requests(member_id, book_id) WHERE status = 'Pending';
CREATE UNIQUE INDEX IF NOT EXISTS one_pending_renewal
    ON renewal_requests(loan_id) WHERE status = 'Pending';
CREATE UNIQUE INDEX IF NOT EXISTS one_active_loan_per_copy
    ON loans(copy_id) WHERE status = 'Active';

--  Indexes on columns that the pages search by since PostgreSQL does not index foreign keys on its own
CREATE INDEX IF NOT EXISTS loans_member_id_idx ON loans(member_id);
CREATE INDEX IF NOT EXISTS loans_copy_id_idx ON loans(copy_id);
CREATE INDEX IF NOT EXISTS copies_book_id_idx ON copies(book_id);
CREATE INDEX IF NOT EXISTS loan_requests_book_status_idx ON loan_requests(book_id, status);
CREATE INDEX IF NOT EXISTS renewal_requests_loan_id_idx ON renewal_requests(loan_id);
CREATE INDEX IF NOT EXISTS renewal_requests_status_idx ON renewal_requests(status);