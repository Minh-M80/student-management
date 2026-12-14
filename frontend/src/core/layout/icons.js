import {
  AppstoreOutlined,
  BookOutlined,
  RobotOutlined,
  SearchOutlined,
  ShoppingOutlined,
  TeamOutlined,
  UserOutlined,
} from '@ant-design/icons';
import { createElement } from 'react';

const icons = {
  AppstoreOutlined,
  BookOutlined,
  RobotOutlined,
  SearchOutlined,
  ShoppingOutlined,
  TeamOutlined,
  UserOutlined,
};

export function resolveIcon(name) {
  const Icon = icons[name] || AppstoreOutlined;
  return createElement(Icon);
}
