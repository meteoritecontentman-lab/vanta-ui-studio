-- scripts/mock-roblox.lua — tiny Roblox API mock so VantaUI.lua can be smoke-tested with the standalone luau CLI.
-- Not shipped to users; test-only.

local function typed(name, mt)
	mt = mt or {}
	mt.__type = name
	return mt
end

function typeof(v)
	local mt = getmetatable(v)
	if type(mt) == "table" and mt.__type then return mt.__type end
	return type(v)
end

-- Color3 -------------------------------------------------------------------
local Color3mt = typed("Color3")
function Color3mt:__tostring() return string.format("Color3(%.3f, %.3f, %.3f)", self.R, self.G, self.B) end
Color3 = {}
function Color3.new(r, g, b) return setmetatable({ R = r or 0, G = g or 0, B = b or 0 }, Color3mt) end
function Color3.fromRGB(r, g, b) return setmetatable({ R = (r or 0) / 255, G = (g or 0) / 255, B = (b or 0) / 255 }, Color3mt) end

-- UDim / UDim2 -------------------------------------------------------------
local UDimmt = typed("UDim")
UDim = {}
function UDim.new(s, o) return setmetatable({ Scale = s or 0, Offset = o or 0 }, UDimmt) end

local UDim2mt = typed("UDim2")
function UDim2mt.__add(a, b)
	return UDim2.new(a.X.Scale + b.X.Scale, a.X.Offset + b.X.Offset, a.Y.Scale + b.Y.Scale, a.Y.Offset + b.Y.Offset)
end
function UDim2mt:__tostring()
	return string.format("UDim2(%s,%s,%s,%s)", tostring(self.X.Scale), tostring(self.X.Offset), tostring(self.Y.Scale), tostring(self.Y.Offset))
end
UDim2 = {}
function UDim2.new(xs, xo, ys, yo)
	return setmetatable({
		X = setmetatable({ Scale = xs or 0, Offset = xo or 0 }, UDimmt),
		Y = setmetatable({ Scale = ys or 0, Offset = yo or 0 }, UDimmt),
	}, UDim2mt)
end
function UDim2.fromOffset(x, y) return UDim2.new(0, x or 0, 0, y or 0) end
function UDim2.fromScale(x, y) return UDim2.new(x or 0, 0, y or 0, 0) end

-- Vector2 ------------------------------------------------------------------
local V2mt = typed("Vector2")
function V2mt.__sub(a, b) return setmetatable({ X = a.X - b.X, Y = a.Y - b.Y }, V2mt) end
function V2mt.__add(a, b) return setmetatable({ X = a.X + b.X, Y = a.Y + b.Y }, V2mt) end
Vector2 = {}
function Vector2.new(x, y) return setmetatable({ X = x or 0, Y = y or 0 }, V2mt) end
Vector2.zero = Vector2.new(0, 0)

-- Misc value constructors ----------------------------------------------------
ColorSequenceKeypoint = { new = function(t, c) return { Time = t or 0, Value = c } end }
ColorSequence = { new = function(...) return { Keypoints = { ... } } end }
NumberSequenceKeypoint = { new = function(t, v, e) return { Time = t or 0, Value = v or 0, Envelope = e or 0 } end }
NumberSequence = { new = function(...) return { Keypoints = { ... } } end }
TweenInfo = { new = function(...) return { ... } end }

-- Enum -------------------------------------------------------------------------
local EnumItemmt = typed("EnumItem")
function EnumItemmt:__tostring() return "Enum." .. tostring(self.EnumType) .. "." .. tostring(self.Name) end
local function enum_category(name)
	local cache = {}
	return setmetatable({}, {
		__index = function(_, k)
			if type(k) ~= "string" then return nil end
			if not cache[k] then cache[k] = setmetatable({ Name = k, Value = #cache + 1, EnumType = name }, EnumItemmt) end
			return cache[k]
		end,
	})
end
Enum = setmetatable({}, {
	__index = function(self, k)
		local c = enum_category(k)
		rawset(self, k, c)
		return c
	end,
})

-- Signals ----------------------------------------------------------------------
local Signal = {}
Signal.__index = Signal
function Signal.new() return setmetatable({ _fns = {} }, Signal) end
function Signal:Connect(fn)
	table.insert(self._fns, fn)
	return { Disconnect = function() end }
end
function Signal:Fire(...)
	for _, fn in ipairs(self._fns) do
		local ok, err = pcall(fn, ...)
		if not ok then print("[signal error] " .. tostring(err)) end
	end
end

-- Instances ----------------------------------------------------------------------
local instances = {}

local function is_instance(v)
	return type(v) == "table" and v._class ~= nil
end

local function new_instance(class, parent)
	local self = setmetatable({
		_class = class,
		_props = { Name = class, ClassName = class },
		_children = {},
		_parent = nil,
		_signals = {},
		_methods = {},
	}, {
		__type = "Instance",
		__index = function(obj, k)
			local d = rawget(obj, "_methods")
			if d[k] then return d[k] end
			local props = rawget(obj, "_props")
			if props[k] ~= nil then return props[k] end
			if k == "ClassName" then return rawget(obj, "_class") end
			if k == "AbsolutePosition" then return Vector2.new(150, 150) end
			if k == "AbsoluteSize" then return Vector2.new(160, 30) end
			if k == "Parent" then return rawget(obj, "_parent") end
			if k == "Destroying" then
				local sigs = rawget(obj, "_signals")
				if not sigs[k] then sigs[k] = Signal.new() end
				return sigs[k]
			end
			if type(k) == "string" and k:match("^%u") then
				local sigs = rawget(obj, "_signals")
				if not sigs[k] then sigs[k] = Signal.new() end
				return sigs[k]
			end
			return nil
		end,
		__newindex = function(obj, k, v)
			if k == "Parent" then
				local old = rawget(obj, "_parent")
				if old then
					for i, c in ipairs(old._children) do
						if c == obj then table.remove(old._children, i) break end
					end
				end
				rawset(obj, "_parent", v)
				if is_instance(v) then table.insert(v._children, obj) end
				return
			end
			rawget(obj, "_props")[k] = v
		end,
	})
	table.insert(instances, self)
	if parent then self.Parent = parent end
	return self
end

local instance_methods = {}
function instance_methods.GetChildren(self)
	local out = {}
	for _, c in ipairs(self._children) do table.insert(out, c) end
	return out
end
function instance_methods.GetDescendants(self)
	local out = {}
	local function walk(node)
		for _, c in ipairs(node._children) do
			table.insert(out, c)
			walk(c)
		end
	end
	walk(self)
	return out
end
function instance_methods.FindFirstChild(self, name, recursive)
	for _, c in ipairs(self._children) do
		if c._props.Name == name then return c end
	end
	if recursive then
		for _, c in ipairs(self._children) do
			local hit = c:FindFirstChild(name, true)
			if hit then return hit end
		end
	end
	return nil
end
function instance_methods.FindFirstChildOfClass(self, class)
	for _, c in ipairs(self._children) do
		if c._class == class then return c end
	end
	return nil
end
function instance_methods.IsA(self, class)
	if class == self._class then return true end
	local map = { Frame = "GuiObject", TextLabel = "GuiObject", TextButton = "GuiObject", TextBox = "GuiObject", ImageLabel = "GuiObject", ScrollingFrame = "GuiObject", GuiButton = "GuiObject" }
	if class == "GuiObject" and map[self._class] then return true end
	return false
end
function instance_methods.Destroy(self)
	self.Parent = nil
	for _, c in ipairs(self._children) do c.Parent = nil end
	self._children = {}
	rawset(self, "_destroyed", true)
end
function instance_methods.SetAttribute(self, k, v) self._props["__attr_" .. tostring(k)] = v end
function instance_methods.GetAttribute(self, k) return self._props["__attr_" .. tostring(k)] end
function instance_methods.GetPropertyChangedSignal(self, name)
	local sigs = self._signals
	local key = "prop:" .. name
	if not sigs[key] then sigs[key] = Signal.new() end
	return sigs[key]
end
function instance_methods.WaitForChild(self, name)
	return self:FindFirstChild(name) or new_instance("Folder")
end
function instance_methods.TweenPosition(self) end
function instance_methods.Play(self) end

local function make(class, parent)
	local inst = new_instance(class, parent)
	for name, fn in pairs(instance_methods) do inst._methods[name] = fn end
	return inst
end

Instance = { new = function(class, parent) return make(class, parent) end }

-- Services -------------------------------------------------------------------------
local local_player
local services = {}

local function service(name)
	if services[name] then return services[name] end
	local svc = make(name)
	if name == "Players" then
		local_player = make("Player")
		local_player.Name = "vantadev"
		local_player.DisplayName = "VantaDev"
		local_player.UserId = 123456789
		local_player._methods.GetUserThumbnailAsync = function(self, userId, ttype, tsize)
			return "rbxthumb://type=AvatarHeadShot&id=" .. tostring(userId), true
		end
		local_player._methods.GetNameFromUserIdAsync = function(self, id) return "Friend" .. tostring(id) end
		svc.LocalPlayer = local_player
		svc._methods.GetUserThumbnailAsync = local_player._methods.GetUserThumbnailAsync
		svc._methods.GetNameFromUserIdAsync = local_player._methods.GetNameFromUserIdAsync
	elseif name == "TweenService" then
		svc._methods.Create = function(self, inst, info, props)
			local tw = make("Tween")
			tw.Completed = Signal.new()
			tw._methods.Play = function() end
			tw._methods.Cancel = function() end
			return tw
		end
	elseif name == "UserInputService" then
		svc._methods.GetMouseLocation = function() return Vector2.new(400, 300) end
	end
	services[name] = svc
	return svc
end

game = {}
function game:GetService(name) return service(name) end
function game:GetObjects() return {} end

function gethui() return service("__hud") end
function getgenv() return _G end
function warn(...)
	local parts = {}
	for i = 1, select("#", ...) do parts[#parts + 1] = tostring(select(i, ...)) end
	print("[warn] " .. table.concat(parts, " "))
end

-- task scheduler: spawns coroutines, runs them until their first yield ------------------
task = {}
function task.spawn(fn, ...)
	if type(fn) ~= "function" then return end
	local co = coroutine.create(fn)
	local ok, err = coroutine.resume(co, ...)
	if not ok then print("[task error] " .. tostring(err)) end
	return co
end
function task.defer(fn, ...) return task.spawn(fn, ...) end
function task.wait(t)
	if coroutine.isyieldable() then return coroutine.yield(t or 0) end
	return 0
end
task.delay = function(t, fn, ...) return task.spawn(fn, ...) end

-- helpers for the smoke driver -----------------------------------------------------------
MOCK = {}
function MOCK.fire(inst, signal_name, ...)
	local sig = inst[signal_name]
	if type(sig) == "table" and sig.Fire then sig:Fire(...) end
end
function MOCK.input(kind)
	return { UserInputType = Enum.UserInputType[kind or "MouseButton1"], Position = Vector2.new(210, 240), KeyCode = Enum.KeyCode.Unknown }
end
