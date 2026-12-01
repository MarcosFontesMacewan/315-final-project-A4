export default function DataStatus({ loading, error }) {
    if (loading) return <p className="empty-state" role="status">Loading data...</p>;
    if (error) return <p className="notice notice-error" role="alert">{error}</p>;
    return null;
  }