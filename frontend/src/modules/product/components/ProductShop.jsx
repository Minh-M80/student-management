import { useEffect, useMemo, useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useSearchParams } from 'react-router-dom';
import { Alert, Badge, Button, Card, Col, Drawer, Empty, Image, Input, InputNumber, List, Modal, Row, Select, Space, Tag, message } from 'antd';
import { ShoppingCartOutlined } from '@ant-design/icons';
import { useProductTypes, useProducts } from '../hooks/useProducts.js';
import { shopApi } from '../api.shop.js';
import { productImageUrl } from '../imageUrl.js';

const money = new Intl.NumberFormat('vi-VN', { style: 'currency', currency: 'VND' });

function cartTotal(items) { return items.reduce((sum, item) => sum + Number(item.product?.Price || 0) * item.quantity, 0); }

export default function ProductShop({ canBuy, canOrders }) {
  const [searchParams] = useSearchParams();
  const [q, setQ] = useState(() => searchParams.get('q') || '');
  const [type, setType] = useState();
  const [cart, setCart] = useState([]);
  const [cartOpen, setCartOpen] = useState(false);
  const [ordersOpen, setOrdersOpen] = useState(false);
  const [orders, setOrders] = useState([]);
  const queryClient = useQueryClient();
  useEffect(() => {
    setQ(searchParams.get('q') || '');
  }, [searchParams]);
  const { data: typePayload } = useProductTypes();
  const types = Array.isArray(typePayload) ? typePayload : [];
  const { products, isLoading } = useProducts({ page: 1, pageSize: 15, q, filters: type ? { type } : {} });
  const total = useMemo(() => cartTotal(cart), [cart]);

  const refreshCart = async () => {
    if (!canBuy) return;
    try { setCart(await shopApi.getCart()); } catch (error) { message.error(error.response?.data?.message || 'Không thể tải giỏ hàng.'); }
  };
  useEffect(() => { refreshCart(); }, [canBuy]);

  const add = async (product) => {
    try { setCart(await shopApi.addToCart(product.ProductID, 1)); message.success('Đã thêm vào giỏ hàng.'); }
    catch (error) { message.error(error.response?.data?.message || 'Không thể thêm vào giỏ hàng.'); }
  };
  const update = async (item, quantity) => {
    if (!quantity) return;
    try { setCart(await shopApi.updateCartItem(item.id, quantity)); }
    catch (error) { message.error(error.response?.data?.message || 'Số lượng vượt quá tồn kho.'); }
  };
  const remove = async (id) => { try { setCart(await shopApi.removeCartItem(id)); } catch (error) { message.error(error.response?.data?.message || 'Không thể xóa sản phẩm.'); } };
  const checkoutMutation = useMutation({
    mutationFn: shopApi.checkout,
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ['products'] });
      setCart([]);
      message.success('Đặt hàng thành công.');
      setCartOpen(false);
      if (canOrders) setOrders(await shopApi.myOrders());
    },
    onError: (error) => message.error(error.response?.data?.message || 'Không thể đặt hàng.'),
  });
  const checkout = () => checkoutMutation.mutateAsync();
  const showOrders = async () => {
    try { setOrders(await shopApi.myOrders()); setOrdersOpen(true); } catch (error) { message.error(error.response?.data?.message || 'Không thể tải đơn hàng.'); }
  };

  return <Space direction="vertical" size="middle" style={{ width: '100%' }}>
    <Space wrap style={{ justifyContent: 'space-between', width: '100%' }}>
      <Input.Search value={q} onChange={(event) => setQ(event.target.value)} placeholder="Tìm sản phẩm..." style={{ width: 280 }} allowClear />
      <Select allowClear value={type} onChange={setType} placeholder="Lọc theo loại" options={types.map((item) => ({ value: item, label: item }))} style={{ width: 180 }} />
      <Space>
        {canOrders && <Button onClick={showOrders}>Đơn hàng của tôi</Button>}
        {canBuy && <Badge count={cart.reduce((sum, item) => sum + item.quantity, 0)}><Button icon={<ShoppingCartOutlined />} onClick={() => setCartOpen(true)}>Giỏ hàng</Button></Badge>}
      </Space>
    </Space>
    {!canBuy && <Alert type="info" message="Bạn đang ở chế độ xem sản phẩm." />}
    <Row gutter={[16, 16]}>
      {products.map((product) => <Col xs={24} sm={12} md={8} lg={6} key={product.ProductID}>
        <Card loading={isLoading} cover={<Image height={180} style={{ objectFit: 'contain' }} src={productImageUrl(product.PathImage)} fallback="/placeholder-product.png" />}>
          <Card.Meta title={product.ProductName} description={<Space direction="vertical"><span>{product.ProductType}</span><strong>{money.format(Number(product.Price || 0))}</strong><span>Tồn kho: {product.Quantity} {product.Unit}</span></Space>} />
          {canBuy && <Button block type="primary" style={{ marginTop: 12 }} disabled={product.Quantity === 0} onClick={() => add(product)}>{product.Quantity === 0 ? 'Hết hàng' : 'Thêm vào giỏ'}</Button>}
        </Card>
      </Col>)}
    </Row>
    {!isLoading && !products.length && <Empty description="Chưa có sản phẩm" />}
    <Drawer title="Giỏ hàng" open={cartOpen} onClose={() => setCartOpen(false)}>
      {!cart.length ? <Empty description="Giỏ hàng đang trống" /> : <Space direction="vertical" style={{ width: '100%' }}>
        <List dataSource={cart} renderItem={(item) => <List.Item actions={[<Button danger type="link" onClick={() => remove(item.id)}>Xóa</Button>]}>
          <List.Item.Meta title={item.product?.ProductName} description={`${money.format(Number(item.product?.Price || 0))} · Tồn kho ${item.product?.Quantity ?? 0}`} />
          <InputNumber min={1} max={item.product?.Quantity} value={item.quantity} onChange={(value) => update(item, value)} />
        </List.Item>} />
        <strong>Tổng: {money.format(total)}</strong>
        <Button type="primary" block loading={checkoutMutation.isPending} onClick={() => Modal.confirm({ title: 'Xác nhận đặt hàng?', onOk: checkout })}>Thanh toán / Đặt hàng</Button>
        <Button block onClick={async () => { setCart(await shopApi.clearCart()); }}>Xóa toàn bộ giỏ hàng</Button>
      </Space>}
    </Drawer>
    <Modal title="Đơn hàng của tôi" open={ordersOpen} onCancel={() => setOrdersOpen(false)} footer={null}>
      {!orders.length ? <Empty description="Chưa có đơn hàng" /> : <List dataSource={orders} renderItem={(order) => <List.Item><Space direction="vertical"><strong>Đơn #{order.id}</strong><span>{money.format(Number(order.totalAmount || 0))} · <Tag color="blue">{order.status}</Tag></span><span>{order.items?.length || 0} sản phẩm</span></Space></List.Item>} />}
    </Modal>
  </Space>;
}
