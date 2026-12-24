import React, { useState } from 'react';
import { Button, Dialog, EmptyState, Field, IconButton, Panel, Progress, Select, Tabs } from '../../ui';
import { useStudio } from '../store/studioState';

export const DevUiRoute: React.FC = () => {
  const { state, dispatch, notify } = useStudio();
  const [tab, setTab] = useState('buttons');
  const [open, setOpen] = useState(false);

  return (
    <div className="mx-auto flex max-w-4xl flex-col gap-4 p-4">
      <Panel
        title="Thư viện thành phần UI (U1)"
        actions={
          <Button
            size="sm"
            onClick={() => dispatch({ type: 'SET_THEME', theme: state.theme === 'dark' ? 'light' : 'dark' })}
          >
            Chuyển giao diện: {state.theme === 'dark' ? 'Tối' : 'Sáng'}
          </Button>
        }
      >
        <div className="mb-4">
          <Tabs
            value={tab}
            onChange={setTab}
            options={[
              { id: 'buttons', label: 'Nút bấm' },
              { id: 'forms', label: 'Form & Tiến độ' },
              { id: 'states', label: 'Hộp thoại & Trạng thái' },
            ]}
          />
        </div>
        {tab === 'buttons' ? (
          <div className="flex flex-wrap items-center gap-2">
            <Button variant="primary" onClick={() => notify('Đã bấm nút chính', 'success')}>
              Nút chính
            </Button>
            <Button variant="secondary">Nút phụ</Button>
            <Button variant="ghost">Nút trong suốt</Button>
            <Button variant="danger">Nút xoá</Button>
            <IconButton label="Biểu tượng">★</IconButton>
          </div>
        ) : null}
        {tab === 'forms' ? (
          <div className="flex flex-col gap-4">
            <Field label="Chọn định dạng" hint="Kích thước tối thiểu 36px để bấm dễ trên mobile.">
              <Select defaultValue="9:16">
                <option value="9:16">Dọc 9:16 (Shorts)</option>
                <option value="16:9">Ngang 16:9 (Full)</option>
              </Select>
            </Field>
            <Progress value={68} label="Đang render mẫu" />
          </div>
        ) : null}
        {tab === 'states' ? (
          <div className="flex flex-col gap-4">
            <EmptyState
              title="Chưa có dữ liệu"
              description="Trạng thái rỗng chuẩn dùng chung cho mọi màn hình."
              action={<Button onClick={() => setOpen(true)}>Mở hộp thoại</Button>}
            />
          </div>
        ) : null}
      </Panel>
      <Dialog
        open={open}
        title="Xác nhận mẫu"
        onClose={() => setOpen(false)}
        footer={
          <>
            <Button onClick={() => setOpen(false)}>Huỷ</Button>
            <Button variant="primary" onClick={() => setOpen(false)}>
              Đồng ý
            </Button>
          </>
        }
      >
        Đây là hộp thoại xác nhận mẫu trong chế độ {state.theme === 'dark' ? 'tối' : 'sáng'}.
      </Dialog>
    </div>
  );
};
