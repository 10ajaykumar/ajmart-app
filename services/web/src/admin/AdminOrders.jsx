import { ErrorNote, Loading, OrderList, useApi } from '../components.jsx';

export default function AdminOrders() {
  const { data, error, isLoading, reload } = useApi('/orders/all');
  return (
    <>
      <div className="console-head">
        <div>
          <span className="eyebrow">Sales</span>
          <h1>All orders</h1>
        </div>
        <button className="btn ghost" onClick={reload}>Refresh</button>
      </div>
      {isLoading && <Loading />}
      {error && <ErrorNote text={error} onRetry={reload} />}
      {data && <OrderList orders={data} showCustomer />}
    </>
  );
}
