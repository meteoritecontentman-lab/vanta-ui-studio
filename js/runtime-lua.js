// js/runtime-lua.js — VantaUI runtime library, shipped into every exported ZIP.
// This is plain Luau source as a string; it is not executed by the browser.

export const RUNTIME_LUA = `--!nocheck
--[[
	VantaUI.lua — runtime library v1.0.0
	Builds a complete Roblox GUI from a Vanta Studio spec table.

		local Vanta = loadstring(game:HttpGet("https://raw.githubusercontent.com/USER/REPO/main/lib/VantaUI.lua"))()
		local spec  = loadstring(game:HttpGet("https://raw.githubusercontent.com/USER/REPO/main/lib/UI.lua"))()
		local Win   = Vanta:Create(spec)

		Win:On("my_button", "Click", function() Win:Notify({ title = "Done", text = "It works." }) end)

	API
		Win:On(elementId, "Click" | "Changed", callback)
		Win:GetVar(name) / Win:SetVar(name, value) / Win.Config[name]
		Win:SetValue(elementId, value) / Win:GetValue(elementId)
		Win:Notify({ title = "Title", text = "Message", duration = 4 })
		Win:SelectTab(tabId)
		Win:SetTitle(title, subtitle) / Win:SetAccent("#RRGGBB")
		Win:Show() / Win:Hide() / Win:Toggle() / Win:Minimize(bool) / Win:Destroy()
]]

local TweenService = game:GetService("TweenService")
local UserInputService = game:GetService("UserInputService")
local Players = game:GetService("Players")
local RunService = game:GetService("RunService")
local SoundService = game:GetService("SoundService")
local LocalPlayer = Players.LocalPlayer

local Vanta = {}
Vanta.Version = "1.0.0"
Vanta.__index = Vanta

-- ===========================================================================
-- Utilities
-- ===========================================================================

local function clamp01(n)
	if n < 0 then return 0 elseif n > 1 then return 1 end
	return n
end

local function create(class, props, children)
	local inst = Instance.new(class)
	if props then
		for k, v in pairs(props) do
			if k ~= "Parent" then
				inst[k] = v
			end
		end
	end
	if children then
		for _, child in ipairs(children) do
			child.Parent = inst
		end
	end
	if props and props.Parent then
		inst.Parent = props.Parent
	end
	return inst
end

local function from_hex(hex, fallback)
	if typeof(hex) == "Color3" then return hex end
	if type(hex) ~= "string" or hex == "" then return fallback or Color3.fromRGB(255, 255, 255) end
	local h = hex:gsub("#", "")
	if #h == 3 then
		h = h:sub(1, 1) .. h:sub(1, 1) .. h:sub(2, 2) .. h:sub(2, 2) .. h:sub(3, 3) .. h:sub(3, 3)
	end
	local r = tonumber(h:sub(1, 2), 16)
	local g = tonumber(h:sub(3, 4), 16)
	local b = tonumber(h:sub(5, 6), 16)
	if not r or not g or not b then return fallback or Color3.fromRGB(255, 255, 255) end
	return Color3.fromRGB(r, g, b)
end

local function to_hex(c)
	return string.format("#%02X%02X%02X", math.floor(c.R * 255 + 0.5), math.floor(c.G * 255 + 0.5), math.floor(c.B * 255 + 0.5))
end

local function mix(c1, c2, a)
	return Color3.new(c1.R + (c2.R - c1.R) * a, c1.G + (c2.G - c1.G) * a, c1.B + (c2.B - c1.B) * a)
end

local function lighten(c, a) return mix(c, Color3.fromRGB(255, 255, 255), a) end
local function darken(c, a) return mix(c, Color3.fromRGB(0, 0, 0), a) end
local function luminance(c) return 0.2126 * c.R + 0.7152 * c.G + 0.0722 * c.B end

local function hsv_to_rgb(h, s, v)
	h = (((h % 360) + 360) % 360) / 60
	local c = v * s
	local x = c * (1 - math.abs((h % 2) - 1))
	local r, g, b = 0, 0, 0
	if h < 1 then r, g, b = c, x, 0
	elseif h < 2 then r, g, b = x, c, 0
	elseif h < 3 then r, g, b = 0, c, x
	elseif h < 4 then r, g, b = 0, x, c
	elseif h < 5 then r, g, b = x, 0, c
	else r, g, b = c, 0, x end
	return Color3.new(r, g, b)
end

local function rgb_to_hsv(c)
	local r, g, b = c.R, c.G, c.B
	local mx = math.max(r, g, b)
	local mn = math.min(r, g, b)
	local d = mx - mn
	local h = 0
	if d > 0 then
		if mx == r then h = ((g - b) / d) % 6
		elseif mx == g then h = (b - r) / d + 2
		else h = (r - g) / d + 4 end
		h = h * 60
	end
	local s = 0
	if mx > 0 then s = d / mx end
	return h, s, mx
end

local function resolve_asset(src)
	if type(src) == "number" then return "rbxassetid://" .. tostring(src) end
	if type(src) ~= "string" or src == "" then return "" end
	if src:match("^%d+$") then return "rbxassetid://" .. src end
	return src
end

local function font_of(name, bold)
	local nm = name or "Gotham"
	if bold and nm == "Gotham" then nm = "GothamBold" end
	local ok, f = pcall(function() return Enum.Font[nm] end)
	if ok and f then return f end
	if bold then return Enum.Font.GothamBold end
	return Enum.Font.Gotham
end

local function fmt_number(n)
	n = tonumber(n) or 0
	if n == math.floor(n) then return tostring(math.floor(n)) end
	local s = string.format("%.4f", n)
	s = s:gsub("0+$", ""):gsub("%.$", "")
	return s
end

local function lines_of(text)
	local out = {}
	local s = tostring(text or "")
	if s == "" then return out end
	for line in string.gmatch(s .. "\\n", "([^\\n]*)\\n") do
		table.insert(out, line)
	end
	return out
end

local function split_pipe(line)
	local out = {}
	local s = tostring(line or "")
	for part in string.gmatch(s .. "|", "([^|]*)|") do
		part = part:gsub("^%s+", ""):gsub("%s+$", "")
		table.insert(out, part)
	end
	return out
end

local EASE_STYLES = {
	Linear = Enum.EasingStyle.Linear, Sine = Enum.EasingStyle.Sine, Quad = Enum.EasingStyle.Quad,
	Cubic = Enum.EasingStyle.Cubic, Quart = Enum.EasingStyle.Quart, Quint = Enum.EasingStyle.Quint,
	Expo = Enum.EasingStyle.Expo, Back = Enum.EasingStyle.Back, Elastic = Enum.EasingStyle.Elastic,
	Bounce = Enum.EasingStyle.Bounce, Spring = Enum.EasingStyle.Spring,
}

local function ease_info(name)
	name = tostring(name or "QuadOut")
	if name == "Linear" then return Enum.EasingStyle.Linear, Enum.EasingDirection.Out end
	local style, dir = name:match("^(%a-)(InOut)$")
	if not style then style, dir = name:match("^(%a-)(Out)$") end
	if not style then style, dir = name:match("^(%a-)(In)$") end
	local es = (style and EASE_STYLES[style]) or Enum.EasingStyle.Quad
	local ed = Enum.EasingDirection.Out
	if dir == "In" then ed = Enum.EasingDirection.In
	elseif dir == "InOut" then ed = Enum.EasingDirection.InOut end
	return es, ed
end

local function tween(inst, time, props, ease, delay)
	local es, ed = ease_info(ease or "QuadOut")
	local tw = TweenService:Create(inst, TweenInfo.new(math.max(0.01, time or 0.2), es, ed, 0, false, delay or 0), props)
	tw:Play()
	return tw
end

local function key_value(name)
	if typeof(name) == "EnumItem" then return name end
	local n = tostring(name or "RightShift")
	local ok, kc = pcall(function() return Enum.KeyCode[n] end)
	if ok and kc then return kc end
	return n
end

local THEME_KEYS = { "accent", "accent2", "bg", "panel", "surface", "element", "elementHover", "stroke", "text", "muted", "danger", "success", "warning" }

local function build_theme(raw)
	raw = raw or {}
	local t = {}
	for _, k in ipairs(THEME_KEYS) do
		t[k] = from_hex(raw[k], Color3.fromRGB(30, 34, 48))
	end
	t.radius = tonumber(raw.radius) or 12
	t.glow = tonumber(raw.glow) or 0.5
	t.font = raw.font or "Gotham"
	t.angle = tonumber(raw.gradient_angle or raw.angle) or 135
	if raw.accentInk and raw.accentInk ~= "" then
		t.accentInk = from_hex(raw.accentInk, Color3.fromRGB(255, 255, 255))
	else
		t.accentInk = luminance(t.accent) > 0.62 and Color3.fromRGB(12, 12, 16) or Color3.fromRGB(255, 255, 255)
	end
	return t
end

local TONES = { accent = "accent", success = "success", warning = "warning", danger = "danger" }

local function accent_of(win, el)
	local s = el.style or {}
	if s.accent and s.accent ~= "" then return from_hex(s.accent, win.Theme.accent) end
	return win.Theme.accent
end

local function text_of(win, el)
	local s = el.style or {}
	if s.text and s.text ~= "" then return from_hex(s.text, win.Theme.text) end
	return win.Theme.text
end

local function tone_of(win, tone)
	return win.Theme[TONES[tone or "accent"] or "accent"] or win.Theme.accent
end

-- A new rounded row with theme-aware background, corner and stroke.
local function new_row(win, el, parent, height, opts)
	opts = opts or {}
	local T = win.Theme
	local s = el.style or {}
	local radius = tonumber(s.radius) or opts.radius or T.radius
	local bg = opts.bg
	if not bg then
		if s.bg and s.bg ~= "" then bg = from_hex(s.bg, T.element) else bg = T.element end
	end
	local frame = create("Frame", {
		Name = el.id,
		BackgroundColor3 = bg,
		BackgroundTransparency = opts.no_bg and 1 or (opts.transparency or 0.1),
		BorderSizePixel = 0,
		Size = UDim2.fromOffset(opts.width or 320, height),
		ZIndex = opts.z or 3,
		Parent = parent,
	})
	if not opts.no_radius then
		create("UICorner", { CornerRadius = UDim.new(0, math.max(0, radius)), Parent = frame })
	end
	local bw = tonumber(s.borderW) or 0
	local stroke = create("UIStroke", {
		Color = (s.border and s.border ~= "" and from_hex(s.border, T.stroke)) or opts.stroke_color or T.stroke,
		Thickness = bw > 0 and bw or 1,
		Transparency = bw > 0 and 0.1 or 0.55,
		Parent = frame,
	})
	local glow = tonumber(s.glow) or 0
	if glow > 0 then
		stroke.Color = accent_of(win, el)
		stroke.Transparency = clamp01(1 - glow * 0.62)
		stroke.Thickness = bw > 0 and bw or 1.2
	end
	return frame, stroke
end

local function add_pair(win, el, frame, x, y, right_inset, title, desc, opts)
	opts = opts or {}
	local T = win.Theme
	local s = el.style or {}
	local font = font_of(win.FontName, true)
	local titleLabel = create("TextLabel", {
		BackgroundTransparency = 1,
		Position = UDim2.fromOffset(x, y),
		Size = UDim2.new(1, -(x + right_inset), 0, 18),
		Font = font,
		TextSize = tonumber(s.fontSize) or opts.title_size or 14,
		TextColor3 = text_of(win, el),
		Text = tostring(title or ""),
		TextXAlignment = Enum.TextXAlignment.Left,
		TextTruncate = Enum.TextTruncate.AtEnd,
		ZIndex = 4,
		Parent = frame,
	})
	local descLabel
	if desc and desc ~= "" then
		descLabel = create("TextLabel", {
			BackgroundTransparency = 1,
			Position = UDim2.fromOffset(x, y + 19),
			Size = UDim2.new(1, -(x + right_inset), 0, 14),
			Font = font_of(win.FontName),
			TextSize = 11,
			TextColor3 = T.muted,
			Text = tostring(desc),
			TextXAlignment = Enum.TextXAlignment.Left,
			TextTruncate = Enum.TextTruncate.AtEnd,
			ZIndex = 4,
			Parent = frame,
		})
	end
	return titleLabel, descLabel
end

local function ripple(frame, input, color)
	local pos = input.Position - frame.AbsolutePosition
	local size = 10
	local r = create("Frame", {
		BackgroundColor3 = color or Color3.fromRGB(255, 255, 255),
		BackgroundTransparency = 0.55,
		BorderSizePixel = 0,
		Size = UDim2.fromOffset(size, size),
		Position = UDim2.fromOffset(pos.X - size / 2, pos.Y - size / 2),
		ZIndex = frame.ZIndex + 4,
		Parent = frame,
	})
	create("UICorner", { CornerRadius = UDim.new(1, 0), Parent = r })
	local tw = TweenService:Create(r, TweenInfo.new(0.5, Enum.EasingStyle.Quad, Enum.EasingDirection.Out), {
		Size = UDim2.fromOffset(220, 220),
		Position = UDim2.fromOffset(pos.X - 110, pos.Y - 110),
		BackgroundTransparency = 1,
	})
	tw:Play()
	tw.Completed:Connect(function() r:Destroy() end)
end

local function is_click(input)
	return input.UserInputType == Enum.UserInputType.MouseButton1 or input.UserInputType == Enum.UserInputType.Touch
end

-- ===========================================================================
-- Element builders
-- ===========================================================================

local Builders = {}

Builders.section = function(win, el, parent)
	local T, p, s = win.Theme, el.props, el.style or {}
	local has_sub = p.subtitle and p.subtitle ~= ""
	local h = has_sub and 42 or 28
	local accent = accent_of(win, el)
	local frame = create("Frame", { Name = el.id, BackgroundTransparency = 1, Size = UDim2.fromOffset(320, h), ZIndex = 3, Parent = parent })
	local accentBar = create("Frame", { BackgroundColor3 = accent, BorderSizePixel = 0, Position = UDim2.fromOffset(0, has_sub and 3 or 6), Size = UDim2.fromOffset(3, has_sub and 30 or 15), ZIndex = 4, Parent = frame })
	create("UICorner", { CornerRadius = UDim.new(1, 0), Parent = accentBar })
	create("TextLabel", {
		BackgroundTransparency = 1, Position = UDim2.fromOffset(12, has_sub and 0 or 3), Size = UDim2.new(1, -16, 0, 20),
		Font = font_of(win.FontName, true), TextSize = tonumber(s.fontSize) or 15, TextColor3 = text_of(win, el),
		Text = tostring(p.label or "Section"), TextXAlignment = Enum.TextXAlignment.Left, ZIndex = 4, Parent = frame,
	})
	if has_sub then
		create("TextLabel", {
			BackgroundTransparency = 1, Position = UDim2.fromOffset(12, 21), Size = UDim2.new(1, -16, 0, 14),
			Font = font_of(win.FontName), TextSize = 11, TextColor3 = T.muted, Text = tostring(p.subtitle),
			TextXAlignment = Enum.TextXAlignment.Left, TextTruncate = Enum.TextTruncate.AtEnd, ZIndex = 4, Parent = frame,
		})
	end
	return { frame = frame, height = h }
end

Builders.divider = function(win, el, parent)
	local T, p = win.Theme, el.props
	local has = p.label and p.label ~= ""
	local h = has and 24 or 14
	local frame = create("Frame", { Name = el.id, BackgroundTransparency = 1, Size = UDim2.fromOffset(320, h), ZIndex = 3, Parent = parent })
	if has then
		create("Frame", { BackgroundColor3 = T.stroke, BackgroundTransparency = 0.4, BorderSizePixel = 0, Position = UDim2.new(0, 0, 0.5, 0), Size = UDim2.new(1, 0, 0, 1), ZIndex = 4, Parent = frame })
		local lbl = create("TextLabel", { BackgroundColor3 = T.bg, BackgroundTransparency = 0, Position = UDim2.fromScale(0.5, 0), AnchorPoint = Vector2.new(0.5, 0), Size = UDim2.fromOffset(math.max(40, #tostring(p.label) * 7 + 20), 18), Font = font_of(win.FontName, true), TextSize = 10, TextColor3 = T.muted, Text = tostring(p.label), ZIndex = 5, Parent = frame })
		create("UICorner", { CornerRadius = UDim.new(1, 0), Parent = lbl })
	else
		create("Frame", { BackgroundColor3 = T.stroke, BackgroundTransparency = 0.4, BorderSizePixel = 0, Position = UDim2.new(0, 0, 0.5, 0), Size = UDim2.new(1, 0, 0, 1), ZIndex = 4, Parent = frame })
	end
	return { frame = frame, height = h }
end

Builders.label = function(win, el, parent)
	local p, s = el.props, el.style or {}
	local align = p.align or "left"
	local frame = create("Frame", { Name = el.id, BackgroundTransparency = 1, Size = UDim2.fromOffset(320, 24), ZIndex = 3, Parent = parent })
	create("TextLabel", {
		BackgroundTransparency = 1, Size = UDim2.fromScale(1, 1), Font = font_of(win.FontName, p.bold == true or s.fontWeight == "700" or s.fontWeight == "600"),
		TextSize = tonumber(s.fontSize) or 13, TextColor3 = text_of(win, el), Text = tostring(p.text or ""),
		TextXAlignment = align == "center" and Enum.TextXAlignment.Center or (align == "right" and Enum.TextXAlignment.Right or Enum.TextXAlignment.Left),
		TextTruncate = Enum.TextTruncate.AtEnd, ZIndex = 4, Parent = frame,
	})
	return { frame = frame, height = 24 }
end

Builders.paragraph = function(win, el, parent)
	local T, p = win.Theme, el.props
	local text = tostring(p.text or "")
	local cpl = math.max(22, math.floor(360 / 6.1))
	local lines = math.max(1, math.ceil(#text / cpl))
	local h = 30 + lines * 16
	local frame = create("Frame", { Name = el.id, BackgroundTransparency = 1, Size = UDim2.fromOffset(320, h), ZIndex = 3, Parent = parent })
	if p.title and p.title ~= "" then
		create("TextLabel", { BackgroundTransparency = 1, Position = UDim2.fromOffset(0, 2), Size = UDim2.new(1, 0, 0, 18), Font = font_of(win.FontName, true), TextSize = 13, TextColor3 = text_of(win, el), Text = tostring(p.title), TextXAlignment = Enum.TextXAlignment.Left, ZIndex = 4, Parent = frame })
	end
	create("TextLabel", { BackgroundTransparency = 1, Position = UDim2.fromOffset(0, 23), Size = UDim2.new(1, 0, 0, h - 23), Font = font_of(win.FontName), TextSize = 12, TextColor3 = T.muted, Text = text, TextWrapped = true, TextXAlignment = Enum.TextXAlignment.Left, TextYAlignment = Enum.TextYAlignment.Top, ZIndex = 4, Parent = frame })
	return { frame = frame, height = h }
end

Builders.callout = function(win, el, parent)
	local T, p = win.Theme, el.props
	local tone = tone_of(win, p.tone)
	local text = tostring(p.text or "")
	local cpl = math.max(22, math.floor(340 / 6.1))
	local lines = math.max(1, math.ceil(#text / cpl))
	local h = 34 + lines * 16
	local frame = new_row(win, el, parent, h, { bg = mix(T.element, tone, 0.12), transparency = 0.05 })
	local bar = create("Frame", { BackgroundColor3 = tone, BorderSizePixel = 0, Position = UDim2.fromOffset(0, 8), Size = UDim2.fromOffset(3, h - 16), ZIndex = 4, Parent = frame })
	create("UICorner", { CornerRadius = UDim.new(1, 0), Parent = bar })
	local chip = create("Frame", { BackgroundColor3 = mix(T.element, tone, 0.35), BorderSizePixel = 0, Position = UDim2.fromOffset(14, 12), Size = UDim2.fromOffset(24, 24), ZIndex = 4, Parent = frame })
	create("UICorner", { CornerRadius = UDim.new(0, 7), Parent = chip })
	create("Frame", { BackgroundColor3 = tone, BorderSizePixel = 0, AnchorPoint = Vector2.new(0.5, 0.5), Position = UDim2.fromScale(0.5, 0.5), Size = UDim2.fromOffset(8, 8), Rotation = 45, ZIndex = 5, Parent = chip })
	create("TextLabel", { BackgroundTransparency = 1, Position = UDim2.fromOffset(48, 9), Size = UDim2.new(1, -62, 0, 16), Font = font_of(win.FontName, true), TextSize = 13, TextColor3 = tone, Text = tostring(p.title or "Note"), TextXAlignment = Enum.TextXAlignment.Left, ZIndex = 4, Parent = frame })
	create("TextLabel", { BackgroundTransparency = 1, Position = UDim2.fromOffset(48, 27), Size = UDim2.new(1, -62, 0, h - 32), Font = font_of(win.FontName), TextSize = 12, TextColor3 = T.muted, Text = text, TextWrapped = true, TextXAlignment = Enum.TextXAlignment.Left, TextYAlignment = Enum.TextYAlignment.Top, ZIndex = 4, Parent = frame })
	return { frame = frame, height = h }
end

Builders.badge = function(win, el, parent)
	local p = el.props
	local tone = p.tone == "neutral" and win.Theme.muted or tone_of(win, p.tone)
	local text = tostring(p.text or "BADGE")
	local frame = create("Frame", { Name = el.id, BackgroundTransparency = 1, Size = UDim2.fromOffset(320, 26), ZIndex = 3, Parent = parent })
	if (p.align or "left") == "center" then
		-- centred badges are placed by anchor
	end
	local pill = create("Frame", { BackgroundColor3 = mix(win.Theme.element, tone, 0.22), BorderSizePixel = 0, Position = UDim2.fromOffset(0, 1), Size = UDim2.fromOffset(math.min(300, 30 + #text * 7.4), 24), ZIndex = 4, Parent = frame })
	create("UICorner", { CornerRadius = UDim.new(1, 0), Parent = pill })
	create("UIStroke", { Color = tone, Transparency = 0.55, Thickness = 1, Parent = pill })
	create("Frame", { BackgroundColor3 = tone, BorderSizePixel = 0, AnchorPoint = Vector2.new(0.5, 0.5), Position = UDim2.fromOffset(13, 12), Size = UDim2.fromOffset(5, 5), Rotation = 45, ZIndex = 5, Parent = pill })
	create("TextLabel", { BackgroundTransparency = 1, Position = UDim2.fromOffset(22, 0), Size = UDim2.new(1, -28, 1, 0), Font = font_of(win.FontName, true), TextSize = 10, TextColor3 = tone, Text = text, TextXAlignment = Enum.TextXAlignment.Left, ZIndex = 5, Parent = pill })
	return { frame = frame, height = 26 }
end

Builders.image = function(win, el, parent)
	local T, p, s = win.Theme, el.props, el.style or {}
	local height = tonumber(p.height) or 120
	local caption = p.caption or ""
	local total = height + (caption ~= "" and 22 or 0)
	local frame = create("Frame", { Name = el.id, BackgroundTransparency = 1, Size = UDim2.fromOffset(320, total), ZIndex = 3, Parent = parent })
	local img = create("ImageLabel", {
		BackgroundColor3 = T.element, BackgroundTransparency = 0.1, BorderSizePixel = 0, Size = UDim2.new(1, 0, 0, height),
		Image = resolve_asset(p.src), ScaleType = p.fit == "contain" and Enum.ScaleType.Fit or Enum.ScaleType.Crop, ZIndex = 4, Parent = frame,
	})
	create("UICorner", { CornerRadius = UDim.new(0, tonumber(s.radius) or T.radius), Parent = img })
	create("UIStroke", { Color = T.stroke, Transparency = 0.5, Thickness = 1, Parent = img })
	if not p.src or p.src == "" then
		create("TextLabel", { BackgroundTransparency = 1, Size = UDim2.fromScale(1, 1), Font = font_of(win.FontName, true), TextSize = 11, TextColor3 = T.muted, Text = "IMAGE  ·  set an asset ID", ZIndex = 5, Parent = img })
	end
	if caption ~= "" then
		create("TextLabel", { BackgroundTransparency = 1, Position = UDim2.fromOffset(4, height + 5), Size = UDim2.new(1, -8, 0, 14), Font = font_of(win.FontName), TextSize = 11, TextColor3 = T.muted, Text = caption, TextXAlignment = Enum.TextXAlignment.Left, TextTruncate = Enum.TextTruncate.AtEnd, ZIndex = 4, Parent = frame })
	end
	return { frame = frame, height = total }
end

Builders.stat = function(win, el, parent)
	local T, p, s = win.Theme, el.props, el.style or {}
	local tone = tone_of(win, p.tone)
	local h = 80
	local frame = new_row(win, el, parent, h, { transparency = 0.1 })
	create("TextLabel", { BackgroundTransparency = 1, Position = UDim2.fromOffset(14, 11), Size = UDim2.new(1, -92, 0, 14), Font = font_of(win.FontName), TextSize = 11, TextColor3 = T.muted, Text = tostring(p.label or ""), TextXAlignment = Enum.TextXAlignment.Left, TextTruncate = Enum.TextTruncate.AtEnd, ZIndex = 4, Parent = frame })
	create("TextLabel", { BackgroundTransparency = 1, Position = UDim2.fromOffset(14, 27), Size = UDim2.new(1, -72, 0, 30), Font = font_of(win.FontName, true), TextSize = tonumber(s.fontSize) or 23, TextColor3 = text_of(win, el), Text = tostring(p.value or "0"), TextXAlignment = Enum.TextXAlignment.Left, TextTruncate = Enum.TextTruncate.AtEnd, ZIndex = 4, Parent = frame })
	if p.trend and p.trend ~= "" then
		create("TextLabel", { BackgroundTransparency = 1, Position = UDim2.new(1, -86, 0, 11), Size = UDim2.fromOffset(72, 14), Font = font_of(win.FontName, true), TextSize = 11, TextColor3 = tone, Text = tostring(p.trend), TextXAlignment = Enum.TextXAlignment.Right, ZIndex = 4, Parent = frame })
	end
	local chip = create("Frame", { BackgroundColor3 = mix(T.element, tone, 0.28), BorderSizePixel = 0, Position = UDim2.new(1, -42, 0, 33), Size = UDim2.fromOffset(28, 28), ZIndex = 4, Parent = frame })
	create("UICorner", { CornerRadius = UDim.new(0, 8), Parent = chip })
	create("Frame", { BackgroundColor3 = tone, BorderSizePixel = 0, AnchorPoint = Vector2.new(0.5, 0.5), Position = UDim2.fromScale(0.5, 0.5), Size = UDim2.fromOffset(9, 9), Rotation = 45, ZIndex = 5, Parent = chip })
	local bar = create("Frame", { BackgroundColor3 = tone, BackgroundTransparency = 0.2, BorderSizePixel = 0, Position = UDim2.new(0, 14, 1, -8), Size = UDim2.fromOffset(26, 3), ZIndex = 4, Parent = frame })
	create("UICorner", { CornerRadius = UDim.new(1, 0), Parent = bar })
	return { frame = frame, height = h }
end

Builders.progress = function(win, el, parent)
	local T, p = win.Theme, el.props
	local accent = accent_of(win, el)
	local h = 60
	local frame = new_row(win, el, parent, h, { transparency = 0.1 })
	add_pair(win, el, frame, 14, 11, 96, p.label or "Progress", nil)
	local valueLabel = create("TextLabel", { BackgroundTransparency = 1, Position = UDim2.new(1, -96, 0, 11), Size = UDim2.fromOffset(82, 16), Font = font_of(win.FontName, true), TextSize = 12, TextColor3 = accent, TextXAlignment = Enum.TextXAlignment.Right, ZIndex = 4, Parent = frame })
	local track = create("Frame", { BackgroundColor3 = darken(T.element, 0.25), BorderSizePixel = 0, Position = UDim2.fromOffset(14, 38), Size = UDim2.new(1, -28, 0, 6), ZIndex = 4, Parent = frame })
	create("UICorner", { CornerRadius = UDim.new(1, 0), Parent = track })
	local fill = create("Frame", { BackgroundColor3 = accent, BorderSizePixel = 0, Size = UDim2.new(0, 0, 1, 0), ZIndex = 5, Parent = track })
	create("UICorner", { CornerRadius = UDim.new(1, 0), Parent = fill })
	create("UIGradient", { Color = ColorSequence.new({ ColorSequenceKeypoint.new(0, accent), ColorSequenceKeypoint.new(1, T.accent2) }), Rotation = 0, Parent = fill })
	local maxV = tonumber(p.max) or 100
	if maxV <= 0 then maxV = 100 end
	local suffix = tostring(p.suffix or "")
	local current = tonumber(p.value) or 0
	local function set(v, silent)
		local n = tonumber(v) or 0
		current = n
		local frac = clamp01(n / maxV)
		valueLabel.Text = tostring(n) .. suffix
		tween(fill, 0.25, { Size = UDim2.new(frac, 0, 1, 0) }, "QuadOut")
	end
	set(current, true)
	return { frame = frame, height = h, set = set, get = function() return current end }
end

Builders.profile = function(win, el, parent)
	local T, p = win.Theme, el.props
	local layout = p.layout or "card"
	local s = el.style or {}
	local h = layout == "compact" and 46 or (layout == "row" and 68 or 96)
	local frame = new_row(win, el, parent, h, { bg = mix(T.element, T.accent, 0.08), transparency = 0.05 })
	local user = LocalPlayer
	local uid_target = tonumber(p.userId) or 0
	local display = user.DisplayName
	local username = user.Name
	local userId = user.UserId
	if uid_target > 0 then
		userId = uid_target
		local okn, nm = pcall(function() return Players:GetNameFromUserIdAsync(uid_target) end)
		username = (okn and nm) or ("User" .. tostring(uid_target))
		display = (not okn) and (p.fallbackName or username) or username
	end
	local av_size = layout == "compact" and 28 or (layout == "row" and 42 or 56)
	local av_x = layout == "compact" and 10 or (layout == "row" and 12 or 14)
	local av_y = math.floor((h - av_size) / 2)
	local tx = av_x + av_size + 12
	local av = create("ImageLabel", { BackgroundColor3 = mix(T.element, T.accent, 0.35), BackgroundTransparency = 0, BorderSizePixel = 0, Image = "", Position = UDim2.fromOffset(av_x, av_y), Size = UDim2.fromOffset(av_size, av_size), ZIndex = 4, Visible = p.showAvatar ~= false, Parent = frame })
	create("UICorner", { CornerRadius = UDim.new(1, 0), Parent = av })
	create("UIStroke", { Color = T.accent, Transparency = 0.35, Thickness = 1.5, Parent = av })
	local initial = create("TextLabel", { BackgroundTransparency = 1, Size = UDim2.fromScale(1, 1), Font = font_of(win.FontName, true), TextSize = av_size * 0.42, TextColor3 = T.text, Text = string.upper(string.sub(display, 1, 1)), ZIndex = 5, Parent = av })
	task.spawn(function()
		local ok, content = pcall(function() return Players:GetUserThumbnailAsync(userId, Enum.ThumbnailType.HeadShot, Enum.ThumbnailSize.Size100x100) end)
		if ok and type(content) == "string" and content ~= "" then
			av.Image = content
			initial.Visible = false
		end
	end)
	if p.showDisplay ~= false then
		local nameY = layout == "compact" and 13 or (layout == "row" and 14 or 20)
		create("TextLabel", { BackgroundTransparency = 1, Position = UDim2.fromOffset(tx, nameY), Size = UDim2.new(1, -(tx + 70), 0, 18), Font = font_of(win.FontName, true), TextSize = layout == "compact" and 13 or 15, TextColor3 = text_of(win, el), Text = display, TextXAlignment = Enum.TextXAlignment.Left, TextTruncate = Enum.TextTruncate.AtEnd, ZIndex = 4, Parent = frame })
	end
	if p.showUsername ~= false and layout ~= "compact" then
		create("TextLabel", { BackgroundTransparency = 1, Position = UDim2.fromOffset(tx, (layout == "row" and 33 or 39)), Size = UDim2.new(1, -(tx + 70), 0, 14), Font = font_of(win.FontName), TextSize = 11, TextColor3 = T.muted, Text = "@" .. username, TextXAlignment = Enum.TextXAlignment.Left, TextTruncate = Enum.TextTruncate.AtEnd, ZIndex = 4, Parent = frame })
	end
	if p.showStatus ~= false then
		local st_y = layout == "compact" and 20 or (layout == "row" and 51 or 59)
		local dot = create("Frame", { BackgroundColor3 = T.success, BorderSizePixel = 0, Position = UDim2.fromOffset(tx, st_y + 4), Size = UDim2.fromOffset(7, 7), ZIndex = 4, Parent = frame })
		create("UICorner", { CornerRadius = UDim.new(1, 0), Parent = dot })
		if layout ~= "compact" then
			create("TextLabel", { BackgroundTransparency = 1, Position = UDim2.fromOffset(tx + 12, st_y), Size = UDim2.new(1, -(tx + 80), 0, 14), Font = font_of(win.FontName), TextSize = 11, TextColor3 = T.muted, Text = tostring(p.statusText or "Online"), TextXAlignment = Enum.TextXAlignment.Left, ZIndex = 4, Parent = frame })
		end
	end
	if p.showId and uid_target > 0 then
		create("TextLabel", { BackgroundTransparency = 1, Position = UDim2.new(1, -96, 0, 10), Size = UDim2.fromOffset(82, 12), Font = font_of(win.FontName), TextSize = 10, TextColor3 = T.muted, Text = "ID " .. tostring(userId), TextXAlignment = Enum.TextXAlignment.Right, ZIndex = 4, Parent = frame })
	end
	if p.showBadges ~= false and layout ~= "compact" then
		local pill = create("Frame", { BackgroundColor3 = mix(T.element, T.accent, 0.3), BorderSizePixel = 0, Position = UDim2.new(1, -72, 0, 12), Size = UDim2.fromOffset(58, 20), ZIndex = 4, Parent = frame })
		create("UICorner", { CornerRadius = UDim.new(1, 0), Parent = pill })
		create("UIStroke", { Color = T.accent, Transparency = 0.5, Thickness = 1, Parent = pill })
		create("TextLabel", { BackgroundTransparency = 1, Size = UDim2.fromScale(1, 1), Font = font_of(win.FontName, true), TextSize = 9, TextColor3 = accent_of(win, el), Text = "ROBLOX", ZIndex = 5, Parent = pill })
	end
	return { frame = frame, height = h }
end

Builders.button = function(win, el, parent)
	local T, p, s = win.Theme, el.props, el.style or {}
	local variant = p.variant or "accent"
	local accent = accent_of(win, el)
	local has_desc = p.desc and p.desc ~= ""
	local h = has_desc and 52 or 42
	local radius = tonumber(s.radius) or T.radius
	local bg, ink, trans
	if variant == "ghost" then
		bg, ink, trans = (s.bg and s.bg ~= "" and from_hex(s.bg, T.element)) or T.element, text_of(win, el), 0.15
	elseif variant == "outline" then
		bg, ink, trans = T.element, accent, 0.8
	elseif variant == "danger" then
		bg, ink, trans = T.danger, Color3.fromRGB(255, 255, 255), 0
		if luminance(T.danger) > 0.7 then ink = Color3.fromRGB(20, 10, 10) end
	else
		bg, ink, trans = accent, T.accentInk, 0
	end
	local frame = create("TextButton", {
		Name = el.id, Text = "", AutoButtonColor = false, BackgroundColor3 = bg, BackgroundTransparency = trans, BorderSizePixel = 0,
		Size = UDim2.fromOffset(320, h), ClipsDescendants = true, ZIndex = 3, Parent = parent,
	})
	create("UICorner", { CornerRadius = UDim.new(0, math.max(0, radius)), Parent = frame })
	if variant == "accent" then
		create("UIGradient", { Color = ColorSequence.new({ ColorSequenceKeypoint.new(0, accent), ColorSequenceKeypoint.new(1, T.accent2) }), Rotation = 0, Parent = frame })
	end
	local strokeColor = variant == "outline" and accent or (s.border and s.border ~= "" and from_hex(s.border)) or (variant == "accent" and lighten(accent, 0.25)) or T.stroke
	local stroke = create("UIStroke", { Color = strokeColor, Thickness = variant == "outline" and 1.3 or 1, Transparency = variant == "outline" and 0.15 or 0.45, Parent = frame })
	local glow = tonumber(s.glow) or 0
	if glow > 0 then
		stroke.Transparency = clamp01(1 - glow * 0.65)
		stroke.Thickness = 1.4
	end
	local label = create("TextLabel", {
		BackgroundTransparency = 1, Size = UDim2.new(1, 0, 0, has_desc and 20 or h), Position = has_desc and UDim2.fromOffset(0, 8) or UDim2.fromOffset(0, 0),
		Font = font_of(win.FontName, true), TextSize = tonumber(s.fontSize) or 14, TextColor3 = ink, Text = tostring(p.label or "Button"), ZIndex = 4, Parent = frame,
	})
	-- small leading marker so buttons stay readable without external icon assets
	local marker = create("Frame", { BackgroundColor3 = ink, BackgroundTransparency = 0.35, BorderSizePixel = 0, Size = UDim2.fromOffset(5, 5), Rotation = 45, AnchorPoint = Vector2.new(0.5, 0.5), Position = UDim2.new(0.5, -(#tostring(p.label or "Button") * 4.1) - 14, 0, has_desc and 18 or h / 2), ZIndex = 4, Parent = frame })
	if has_desc then
		create("TextLabel", { BackgroundTransparency = 1, Position = UDim2.fromOffset(0, 26), Size = UDim2.new(1, 0, 0, 14), Font = font_of(win.FontName), TextSize = 11, TextColor3 = ink, TextTransparency = 0.25, Text = tostring(p.desc), ZIndex = 4, Parent = frame })
	end
	local hover_bg = variant == "ghost" and T.elementHover or lighten(bg, 0.1)
	if variant == "accent" then hover_bg = lighten(accent, 0.14) end
	frame.MouseEnter:Connect(function()
		win:_play("hover")
		tween(frame, 0.16, { BackgroundColor3 = hover_bg }, "QuadOut")
		if glow == 0 then tween(stroke, 0.16, { Transparency = 0.2 }, "QuadOut") end
	end)
	frame.MouseLeave:Connect(function()
		tween(frame, 0.18, { BackgroundColor3 = bg }, "QuadOut")
		if glow == 0 then tween(stroke, 0.18, { Transparency = variant == "outline" and 0.15 or 0.45 }, "QuadOut") end
	end)
	frame.MouseButton1Click:Connect(function(input)
		win:_play("click")
		ripple(frame, input, ink)
		win:_fire(el.id, "Click")
	end)
	return { frame = frame, height = h }
end

-- ===========================================================================
-- Toggle
-- ===========================================================================

Builders.toggle = function(win, el, parent, ctx)
	local T, p, s = win.Theme, el.props, el.style or {}
	local accent = accent_of(win, el)
	local h = 58
	local frame, stroke = new_row(win, el, parent, h, { transparency = 0.1 })
	add_pair(win, el, frame, 14, 11, 76, p.label or "Toggle", p.desc, nil)
	local sw = create("Frame", { BackgroundColor3 = T.stroke, BorderSizePixel = 0, AnchorPoint = Vector2.new(1, 0.5), Position = UDim2.new(1, -14, 0.5, 0), Size = UDim2.fromOffset(42, 24), ClipsDescendants = true, ZIndex = 4, Parent = frame })
	create("UICorner", { CornerRadius = UDim.new(1, 0), Parent = sw })
	local knob = create("Frame", { BackgroundColor3 = T.muted, BorderSizePixel = 0, Position = UDim2.fromOffset(3, 3), Size = UDim2.fromOffset(18, 18), ZIndex = 5, Parent = sw })
	create("UICorner", { CornerRadius = UDim.new(1, 0), Parent = knob })

	local state = false
	local bind = el.bind
	if bind and bind ~= "" and win.Config[bind] ~= nil then
		state = win.Config[bind] == true
	else
		state = p.default == true
	end

	local function render(on, animate)
		if animate then
			tween(sw, 0.2, { BackgroundColor3 = on and accent or T.stroke }, "QuadOut")
			tween(knob, 0.22, { Position = on and UDim2.new(1, -21, 0, 3) or UDim2.fromOffset(3, 3), BackgroundColor3 = on and Color3.fromRGB(255, 255, 255) or T.muted }, "QuadOut")
		else
			sw.BackgroundColor3 = on and accent or T.stroke
			knob.Position = on and UDim2.new(1, -21, 0, 3) or UDim2.fromOffset(3, 3)
			knob.BackgroundColor3 = on and Color3.fromRGB(255, 255, 255) or T.muted
		end
	end
	render(state, false)

	local function set(v, silent)
		local new_state = v == true
		if new_state == state and silent then return end
		state = new_state
		render(state, not silent)
		if not silent then
			win:_play(state and "toggleOn" or "toggleOff")
			win:_emit(el, state)
		end
	end

	frame.MouseEnter:Connect(function() tween(frame, 0.15, { BackgroundColor3 = (s.bg and s.bg ~= "" and from_hex(s.bg, T.element)) or T.elementHover }, "QuadOut") end)
	frame.MouseLeave:Connect(function() tween(frame, 0.15, { BackgroundColor3 = (s.bg and s.bg ~= "" and from_hex(s.bg, T.element)) or T.element }, "QuadOut") end)
	frame.InputBegan:Connect(function(input)
		if is_click(input) then
			win:_play("hover")
			set(not state, false)
		end
	end)
	return { frame = frame, height = h, set = set, get = function() return state end }
end

-- ===========================================================================
-- Slider
-- ===========================================================================

Builders.slider = function(win, el, parent)
	local T, p, s = win.Theme, el.props, el.style or {}
	local accent = accent_of(win, el)
	local minV = tonumber(p.min) or 0
	local maxV = tonumber(p.max) or 100
	if maxV <= minV then maxV = minV + 1 end
	local step = tonumber(p.step) or 1
	if step <= 0 then step = 1 end
	local decimals = tonumber(p.decimals) or 0
	local suffix = tostring(p.suffix or "")
	local h = 64
	local frame, stroke = new_row(win, el, parent, h, { transparency = 0.1 })
	add_pair(win, el, frame, 14, 10, 100, p.label or "Slider", nil, nil)
	local valueLabel = create("TextLabel", { BackgroundTransparency = 1, Position = UDim2.new(1, -100, 0, 10), Size = UDim2.fromOffset(86, 18), Font = font_of(win.FontName, true), TextSize = 12, TextColor3 = accent, TextXAlignment = Enum.TextXAlignment.Right, ZIndex = 4, Parent = frame })
	local track = create("Frame", { BackgroundColor3 = darken(T.element, 0.25), BorderSizePixel = 0, Position = UDim2.fromOffset(14, 42), Size = UDim2.new(1, -28, 0, 6), ZIndex = 4, Parent = frame })
	create("UICorner", { CornerRadius = UDim.new(1, 0), Parent = track })
	local fill = create("Frame", { BackgroundColor3 = accent, BorderSizePixel = 0, Size = UDim2.new(0, 0, 1, 0), ZIndex = 5, Parent = track })
	create("UICorner", { CornerRadius = UDim.new(1, 0), Parent = fill })
	create("UIGradient", { Color = ColorSequence.new({ ColorSequenceKeypoint.new(0, accent), ColorSequenceKeypoint.new(1, T.accent2) }), Rotation = 0, Parent = fill })
	local knob = create("Frame", { BackgroundColor3 = Color3.fromRGB(255, 255, 255), BorderSizePixel = 0, AnchorPoint = Vector2.new(0.5, 0.5), Position = UDim2.new(0, 0, 0.5, 0), Size = UDim2.fromOffset(14, 14), ZIndex = 6, Parent = track })
	create("UICorner", { CornerRadius = UDim.new(1, 0), Parent = knob })
	create("UIStroke", { Color = accent, Thickness = 2, Transparency = 0, Parent = knob })

	local value = minV
	local function quantize(raw)
		local v = math.clamp(raw, minV, maxV)
		if step > 0 then
			v = minV + math.floor((v - minV) / step + 0.5) * step
		end
		v = math.clamp(v, minV, maxV)
		local mult = 10 ^ decimals
		return math.floor(v * mult + 0.5) / mult
	end
	local function paint()
		local frac = clamp01((value - minV) / (maxV - minV))
		fill.Size = UDim2.new(frac, 0, 1, 0)
		knob.Position = UDim2.new(frac, 0, 0.5, 0)
		valueLabel.Text = string.format("%." .. tostring(decimals) .. "f", value) .. suffix
	end
	local function set(v, silent)
		local q = quantize(tonumber(v) or minV)
		local changed = q ~= value
		value = q
		paint()
		if not silent and changed then win:_emit(el, value) end
	end
	value = quantize(tonumber(p.default) or minV)
	if el.bind and el.bind ~= "" and type(win.Config[el.bind]) == "number" then value = quantize(win.Config[el.bind]) end
	paint()

	local dragging = false
	local function from_x(x)
		local frac = clamp01((x - track.AbsolutePosition.X) / math.max(1, track.AbsoluteSize.X))
		set(minV + (maxV - minV) * frac, false)
	end
	track.InputBegan:Connect(function(input)
		if is_click(input) then
			dragging = true
			win:_play("click")
			from_x(input.Position.X)
			tween(knob, 0.12, { Size = UDim2.fromOffset(18, 18) }, "QuadOut")
		end
	end)
	win._conns[#win._conns + 1] = UserInputService.InputChanged:Connect(function(input)
		if dragging and (input.UserInputType == Enum.UserInputType.MouseMovement or input.UserInputType == Enum.UserInputType.Touch) then
			from_x(input.Position.X)
		end
	end)
	win._conns[#win._conns + 1] = UserInputService.InputEnded:Connect(function(input)
		if dragging and (input.UserInputType == Enum.UserInputType.MouseButton1 or input.UserInputType == Enum.UserInputType.Touch) then
			dragging = false
			tween(knob, 0.14, { Size = UDim2.fromOffset(14, 14) }, "BackOut")
		end
	end)
	return { frame = frame, height = h, set = set, get = function() return value end }
end

-- ===========================================================================
-- Dropdown
-- ===========================================================================

Builders.dropdown = function(win, el, parent)
	local T, p, s = win.Theme, el.props, el.style or {}
	local accent = accent_of(win, el)
	local options = p.options or {}
	if type(options) ~= "table" then options = {} end
	if #options == 0 then options = { "Option 1" } end
	local h = 58
	local frame, stroke = new_row(win, el, parent, h, { transparency = 0.1 })
	add_pair(win, el, frame, 14, 11, 172, p.label or "Dropdown", nil, nil)
	local box = create("TextButton", { Name = "Box", Text = "", AutoButtonColor = false, BackgroundColor3 = T.surface, BackgroundTransparency = 0.05, BorderSizePixel = 0, Position = UDim2.new(1, -158, 0.5, -16), Size = UDim2.fromOffset(144, 32), ZIndex = 4, Parent = frame })
	create("UICorner", { CornerRadius = UDim.new(0, math.min(10, T.radius)), Parent = box })
	local boxStroke = create("UIStroke", { Color = T.stroke, Thickness = 1, Transparency = 0.2, Parent = box })
	local selectedLabel = create("TextLabel", { BackgroundTransparency = 1, Position = UDim2.fromOffset(10, 0), Size = UDim2.new(1, -32, 1, 0), Font = font_of(win.FontName), TextSize = 12, TextColor3 = T.text, TextXAlignment = Enum.TextXAlignment.Left, TextTruncate = Enum.TextTruncate.AtEnd, ZIndex = 5, Parent = box })
	local chevron = create("TextLabel", { BackgroundTransparency = 1, Position = UDim2.new(1, -24, 0.5, -8), Size = UDim2.fromOffset(16, 16), Font = font_of(win.FontName, true), TextSize = 12, TextColor3 = T.muted, Text = "v", ZIndex = 5, Parent = box })

	local value = tostring(p.default or options[1])
	if el.bind and el.bind ~= "" and type(win.Config[el.bind]) == "string" and win.Config[el.bind] ~= "" then value = win.Config[el.bind] end
	selectedLabel.Text = value

	local list, listScroll, searchBox, optButtons
	local open = false
	local function close()
		if not open then return end
		open = false
		if list then list.Visible = false end
		boxStroke.Color = T.stroke
		boxStroke.Transparency = 0.2
		chevron.Rotation = 0
		if win._open_dropdown == close then win._open_dropdown = nil end
	end

	local function refresh_markers()
		if not optButtons then return end
		for _, o in ipairs(optButtons) do
			if o.marker then o.marker.Visible = (o.text == value) end
		end
	end

	local function set(v, silent)
		local sv = tostring(v)
		local found = false
		for _, o in ipairs(options) do if tostring(o) == sv then found = true break end end
		if not found then return end
		value = sv
		selectedLabel.Text = sv
		refresh_markers()
		if not silent then
			win:_play("click")
			win:_emit(el, sv)
			close()
		end
	end

	local function ensure_list()
		if list then return end
		local count = #options
		local rowH = 28
		local searchH = (p.search and true or false) and 32 or 0
		local listH = math.min(206, 10 + searchH + count * rowH)
		list = create("Frame", { Name = el.id .. "_List", BackgroundColor3 = T.surface, BorderSizePixel = 0, Size = UDim2.fromOffset(144, listH), Visible = false, ZIndex = 60, Parent = parent })
		create("UICorner", { CornerRadius = UDim.new(0, math.min(10, T.radius)), Parent = list })
		create("UIStroke", { Color = accent, Thickness = 1, Transparency = 0.35, Parent = list })
		listScroll = create("ScrollingFrame", { BackgroundTransparency = 1, BorderSizePixel = 0, Position = UDim2.fromOffset(0, 4 + searchH), Size = UDim2.new(1, 0, 1, -(8 + searchH)), CanvasSize = UDim2.new(0, 0, 0, count * rowH), ScrollBarThickness = 2, ScrollBarImageColor3 = T.stroke, ScrollingDirection = Enum.ScrollingDirection.Y, ZIndex = 61, Parent = list })
		if p.search then
			searchBox = create("TextBox", { BackgroundColor3 = T.element, BackgroundTransparency = 0.1, BorderSizePixel = 0, Position = UDim2.fromOffset(6, 6), Size = UDim2.new(1, -12, 0, 24), Font = font_of(win.FontName), TextSize = 11, TextColor3 = T.text, PlaceholderText = "Search...", PlaceholderColor3 = T.muted, Text = "", ClearTextOnFocus = false, ZIndex = 61, Parent = list })
		end
		optButtons = {}
		for i, opt in ipairs(options) do
			local ob = create("TextButton", { Text = "", AutoButtonColor = false, BackgroundColor3 = T.elementHover, BackgroundTransparency = 1, BorderSizePixel = 0, Position = UDim2.fromOffset(0, (i - 1) * rowH), Size = UDim2.new(1, 0, 0, rowH), ZIndex = 62, Parent = listScroll })
			create("TextLabel", { BackgroundTransparency = 1, Position = UDim2.fromOffset(12, 0), Size = UDim2.new(1, -20, 1, 0), Font = font_of(win.FontName), TextSize = 12, TextColor3 = T.text, Text = tostring(opt), TextXAlignment = Enum.TextXAlignment.Left, TextTruncate = Enum.TextTruncate.AtEnd, ZIndex = 63, Parent = ob })
			local marker = create("Frame", { BackgroundColor3 = accent, BorderSizePixel = 0, AnchorPoint = Vector2.new(0, 0.5), Position = UDim2.fromOffset(0, rowH / 2), Size = UDim2.fromOffset(2, 14), ZIndex = 64, Visible = (tostring(opt) == value), Parent = ob })
			create("UICorner", { CornerRadius = UDim.new(1, 0), Parent = marker })
			ob.MouseEnter:Connect(function()
				win:_play("hover")
				ob.BackgroundTransparency = 0.35
				ob:FindFirstChildOfClass("TextLabel").TextColor3 = accent
			end)
			ob.MouseLeave:Connect(function()
				ob.BackgroundTransparency = 1
				ob:FindFirstChildOfClass("TextLabel").TextColor3 = T.text
			end)
			ob.MouseButton1Click:Connect(function() set(tostring(opt), false) end)
			optButtons[i] = { button = ob, text = tostring(opt), marker = marker, label = ob:FindFirstChildOfClass("TextLabel") }
		end
		if searchBox then
			searchBox:GetPropertyChangedSignal("Text"):Connect(function()
				local q = string.lower(searchBox.Text)
				for _, o in ipairs(optButtons) do
					o.button.Visible = (q == "" or string.find(string.lower(o.text), q, 1, true) ~= nil)
				end
			end)
		end
		refresh_markers()
	end

	box.MouseButton1Click:Connect(function()
		if open then close() return end
		if win._open_dropdown and win._open_dropdown ~= close then pcall(win._open_dropdown) end
		ensure_list()
		local dx = box.AbsolutePosition.X - parent.AbsolutePosition.X
		local dy = box.AbsolutePosition.Y - parent.AbsolutePosition.Y + 36
		local visW = parent.Parent and parent.Parent.AbsoluteSize.X or parent.AbsoluteSize.X
		dx = math.clamp(dx, 4, math.max(4, visW - 148))
		list.Position = UDim2.fromOffset(dx, dy)
		list.Visible = true
		open = true
		win._open_dropdown = close
		boxStroke.Color = accent
		boxStroke.Transparency = 0
		chevron.Rotation = 180
		win:_play("click")
		if searchBox then searchBox.Text = "" end
	end)
	box.MouseEnter:Connect(function() win:_play("hover"); if not open then tween(box, 0.14, { BackgroundColor3 = T.elementHover }, "QuadOut") end end)
	box.MouseLeave:Connect(function() if not open then tween(box, 0.14, { BackgroundColor3 = T.surface }, "QuadOut") end end)

	return { frame = frame, height = h, set = set, get = function() return value end }
end

-- ===========================================================================
-- Keybind
-- ===========================================================================

Builders.keybind = function(win, el, parent)
	local T, p = win.Theme, el.props
	local accent = accent_of(win, el)
	local h = 48
	local frame, stroke = new_row(win, el, parent, h, { transparency = 0.1 })
	add_pair(win, el, frame, 14, 14, 126, p.label or "Keybind", nil, nil)
	local chip = create("TextButton", { Name = "Chip", Text = "", AutoButtonColor = false, BackgroundColor3 = T.surface, BackgroundTransparency = 0.05, BorderSizePixel = 0, Position = UDim2.new(1, -112, 0.5, -14), Size = UDim2.fromOffset(98, 28), ZIndex = 4, Parent = frame })
	create("UICorner", { CornerRadius = UDim.new(0, math.min(8, T.radius)), Parent = chip })
	local chipStroke = create("UIStroke", { Color = T.stroke, Thickness = 1, Transparency = 0.2, Parent = chip })
	local keyLabel = create("TextLabel", { BackgroundTransparency = 1, Size = UDim2.fromScale(1, 1), Font = font_of(win.FontName, true), TextSize = 11, TextColor3 = T.text, Text = "", ZIndex = 5, Parent = chip })

	local value = tostring(p.default or "RightShift")
	if el.bind and el.bind ~= "" and win.Config[el.bind] ~= nil then
		local cv = win.Config[el.bind]
		if typeof(cv) == "EnumItem" then value = cv.Name else value = tostring(cv) end
	end
	local listening = false
	local function paint()
		keyLabel.Text = listening and "Press a key..." or value
		keyLabel.TextColor3 = listening and accent or T.text
		chipStroke.Color = listening and accent or T.stroke
		chipStroke.Transparency = listening and 0 or 0.2
	end
	paint()

	local function set(v, silent)
		if typeof(v) == "EnumItem" then value = v.Name else value = tostring(v) end
		paint()
		if not silent then win:_emit(el, key_value(value)) end
	end

	chip.MouseButton1Click:Connect(function()
		listening = true
		paint()
		win:_play("click")
	end)
	chip.MouseEnter:Connect(function() win:_play("hover"); if not listening then tween(chip, 0.14, { BackgroundColor3 = T.elementHover }, "QuadOut") end end)
	chip.MouseLeave:Connect(function() if not listening then tween(chip, 0.14, { BackgroundColor3 = T.surface }, "QuadOut") end end)

	win._conns[#win._conns + 1] = UserInputService.InputBegan:Connect(function(input, gameProcessed)
		if not listening then return end
		if input.UserInputType == Enum.UserInputType.Keyboard then
			if input.KeyCode == Enum.KeyCode.Unknown then return end
			listening = false
			if input.KeyCode == Enum.KeyCode.Backspace then
				paint()
				return
			end
			if input.KeyCode == Enum.KeyCode.Escape then
				paint()
				return
			end
			value = input.KeyCode.Name
			paint()
			win:_play("click")
			win:_emit(el, input.KeyCode)
		elseif input.UserInputType == Enum.UserInputType.MouseButton3 then
			listening = false
			value = "MouseButton3"
			paint()
			win:_emit(el, "MouseButton3")
		end
	end)
	return { frame = frame, height = h, set = set, get = function() return key_value(value) end }
end

-- ===========================================================================
-- Text input / textarea
-- ===========================================================================

Builders.input = function(win, el, parent)
	local T, p = win.Theme, el.props
	local accent = accent_of(win, el)
	local h = 58
	local frame, stroke = new_row(win, el, parent, h, { transparency = 0.1 })
	add_pair(win, el, frame, 14, 11, 172, p.label or "Input", nil, nil)
	local box = create("Frame", { Name = "Box", BackgroundColor3 = T.surface, BackgroundTransparency = 0.05, BorderSizePixel = 0, Position = UDim2.new(1, -162, 0.5, -15), Size = UDim2.fromOffset(148, 30), ZIndex = 4, Parent = frame })
	create("UICorner", { CornerRadius = UDim.new(0, math.min(8, T.radius)), Parent = box })
	local boxStroke = create("UIStroke", { Color = T.stroke, Thickness = 1, Transparency = 0.2, Parent = box })
	local tb = create("TextBox", { BackgroundTransparency = 1, Position = UDim2.fromOffset(9, 0), Size = UDim2.new(1, -18, 1, 0), Font = font_of(win.FontName), TextSize = 12, TextColor3 = T.text, PlaceholderText = tostring(p.placeholder or ""), PlaceholderColor3 = T.muted, Text = "", ClearTextOnFocus = p.clearOnFocus == true, TextXAlignment = Enum.TextXAlignment.Left, ZIndex = 5, Parent = box })
	local value = tostring(p.default or "")
	if el.bind and el.bind ~= "" and win.Config[el.bind] ~= nil then value = tostring(win.Config[el.bind]) end
	tb.Text = value
	local function set(v, silent)
		value = tostring(v or "")
		if tb.Text ~= value then tb.Text = value end
		if not silent then win:_emit(el, value) end
	end
	local function commit()
		if tb.Text ~= value then
			value = tb.Text
			win:_play("click")
			win:_emit(el, value)
		end
	end
	tb.Focused:Connect(function()
		tween(boxStroke, 0.15, { Color = accent, Transparency = 0 }, "QuadOut")
	end)
	tb.FocusLost:Connect(function()
		tween(boxStroke, 0.15, { Color = T.stroke, Transparency = 0.2 }, "QuadOut")
		commit()
	end)
	box.MouseEnter:Connect(function() win:_play("hover") end)
	return { frame = frame, height = h, set = set, get = function() return value end }
end

Builders.textarea = function(win, el, parent)
	local T, p = win.Theme, el.props
	local accent = accent_of(win, el)
	local lines = math.max(2, tonumber(p.lines) or 3)
	local boxH = lines * 18 + 10
	local h = 42 + boxH
	local frame, stroke = new_row(win, el, parent, h, { transparency = 0.1 })
	add_pair(win, el, frame, 14, 11, 30, p.label or "Text area", nil, nil)
	local box = create("Frame", { Name = "Box", BackgroundColor3 = T.surface, BackgroundTransparency = 0.05, BorderSizePixel = 0, Position = UDim2.fromOffset(14, 34), Size = UDim2.new(1, -28, 0, boxH), ZIndex = 4, Parent = frame })
	create("UICorner", { CornerRadius = UDim.new(0, math.min(8, T.radius)), Parent = box })
	local boxStroke = create("UIStroke", { Color = T.stroke, Thickness = 1, Transparency = 0.2, Parent = box })
	local tb = create("TextBox", { BackgroundTransparency = 1, Position = UDim2.fromOffset(10, 5), Size = UDim2.new(1, -20, 1, -10), Font = font_of(win.FontName), TextSize = 12, TextColor3 = T.text, PlaceholderText = tostring(p.placeholder or ""), PlaceholderColor3 = T.muted, Text = "", MultiLine = true, TextWrapped = true, ClearTextOnFocus = false, TextXAlignment = Enum.TextXAlignment.Left, TextYAlignment = Enum.TextYAlignment.Top, ZIndex = 5, Parent = box })
	local value = tostring(p.default or "")
	if el.bind and el.bind ~= "" and win.Config[el.bind] ~= nil then value = tostring(win.Config[el.bind]) end
	tb.Text = value
	local function set(v, silent)
		value = tostring(v or "")
		if tb.Text ~= value then tb.Text = value end
		if not silent then win:_emit(el, value) end
	end
	tb.Focused:Connect(function() tween(boxStroke, 0.15, { Color = accent, Transparency = 0 }, "QuadOut") end)
	tb.FocusLost:Connect(function()
		tween(boxStroke, 0.15, { Color = T.stroke, Transparency = 0.2 }, "QuadOut")
		if tb.Text ~= value then
			value = tb.Text
			win:_play("click")
			win:_emit(el, value)
		end
	end)
	return { frame = frame, height = h, set = set, get = function() return value end }
end

-- ===========================================================================
-- Color picker
-- ===========================================================================

Builders.colorpicker = function(win, el, parent)
	local T, p = win.Theme, el.props
	local accent = accent_of(win, el)
	local h = 52
	local frame, stroke = new_row(win, el, parent, h, { transparency = 0.1 })
	add_pair(win, el, frame, 14, 16, 104, p.label or "Color", nil, nil)
	local swatch = create("TextButton", { Name = "Swatch", Text = "", AutoButtonColor = false, BackgroundColor3 = Color3.fromRGB(255, 255, 255), BorderSizePixel = 0, Position = UDim2.new(1, -86, 0.5, -14), Size = UDim2.fromOffset(72, 28), ZIndex = 4, Parent = frame })
	create("UICorner", { CornerRadius = UDim.new(0, math.min(8, T.radius)), Parent = swatch })
	local swatchStroke = create("UIStroke", { Color = T.stroke, Thickness = 1, Transparency = 0.15, Parent = swatch })

	local color
	if el.bind and el.bind ~= "" and win.Config[el.bind] ~= nil then
		local cv = win.Config[el.bind]
		if typeof(cv) == "Color3" then color = cv else color = from_hex(tostring(cv)) end
	else
		color = from_hex(p.default or "#7c5cff")
	end
	local hh, ss, vv = rgb_to_hsv(color)
	swatch.BackgroundColor3 = color

	local popup, sv, svDot, hueBar, hueDot, hexBox, preview
	local open = false
	local dragging = nil
	local update_from_input

	local function paint_sv()
		if not popup then return end
		sv.BackgroundColor3 = hsv_to_rgb(hh, 1, 1)
		svDot.Position = UDim2.new(ss, -5, 1 - vv, -5)
		hueDot.Position = UDim2.new(hh / 360, -3, 0.5, 0)
		preview.BackgroundColor3 = color
		hexBox.Text = to_hex(color)
		swatch.BackgroundColor3 = color
	end
	local function apply_color(c, silent)
		color = c
		hh, ss, vv = rgb_to_hsv(c)
		paint_sv()
		if not silent then win:_emit(el, color) end
	end
	local function ensure_popup()
		if popup then return end
		popup = create("Frame", { Name = el.id .. "_Picker", BackgroundColor3 = T.surface, BorderSizePixel = 0, Size = UDim2.fromOffset(196, 174), Visible = false, ZIndex = 70, Parent = parent })
		create("UICorner", { CornerRadius = UDim.new(0, math.min(12, T.radius)), Parent = popup })
		create("UIStroke", { Color = accent, Thickness = 1, Transparency = 0.35, Parent = popup })
		sv = create("Frame", { BackgroundColor3 = hsv_to_rgb(hh, 1, 1), BorderSizePixel = 0, Position = UDim2.fromOffset(14, 14), Size = UDim2.fromOffset(168, 92), ClipsDescendants = true, ZIndex = 71, Parent = popup })
		create("UICorner", { CornerRadius = UDim.new(0, 6), Parent = sv })
		local white = create("Frame", { BackgroundColor3 = Color3.fromRGB(255, 255, 255), BorderSizePixel = 0, Size = UDim2.fromScale(1, 1), ZIndex = 72, Parent = sv })
		create("UIGradient", { Color = ColorSequence.new(Color3.fromRGB(255, 255, 255)), Transparency = NumberSequence.new({ NumberSequenceKeypoint.new(0, 0), NumberSequenceKeypoint.new(1, 1) }), Rotation = 0, Parent = white })
		local black = create("Frame", { BackgroundColor3 = Color3.fromRGB(0, 0, 0), BorderSizePixel = 0, Size = UDim2.fromScale(1, 1), ZIndex = 73, Parent = sv })
		create("UIGradient", { Transparency = NumberSequence.new({ NumberSequenceKeypoint.new(0, 1), NumberSequenceKeypoint.new(1, 0) }), Rotation = 90, Parent = black })
		svDot = create("Frame", { BackgroundColor3 = Color3.fromRGB(255, 255, 255), BorderSizePixel = 0, AnchorPoint = Vector2.new(0.5, 0.5), Size = UDim2.fromOffset(10, 10), ZIndex = 74, Parent = sv })
		create("UICorner", { CornerRadius = UDim.new(1, 0), Parent = svDot })
		create("UIStroke", { Color = Color3.fromRGB(0, 0, 0), Thickness = 1.5, Transparency = 0.3, Parent = svDot })

		hueBar = create("Frame", { BackgroundColor3 = Color3.fromRGB(255, 255, 255), BorderSizePixel = 0, Position = UDim2.fromOffset(14, 114), Size = UDim2.fromOffset(168, 10), ZIndex = 71, Parent = popup })
		create("UICorner", { CornerRadius = UDim.new(1, 0), Parent = hueBar })
		create("UIGradient", { Color = ColorSequence.new({ ColorSequenceKeypoint.new(0, Color3.fromRGB(255, 0, 0)), ColorSequenceKeypoint.new(0.1667, Color3.fromRGB(255, 255, 0)), ColorSequenceKeypoint.new(0.3333, Color3.fromRGB(0, 255, 0)), ColorSequenceKeypoint.new(0.5, Color3.fromRGB(0, 255, 255)), ColorSequenceKeypoint.new(0.6667, Color3.fromRGB(0, 0, 255)), ColorSequenceKeypoint.new(0.8333, Color3.fromRGB(255, 0, 255)), ColorSequenceKeypoint.new(1, Color3.fromRGB(255, 0, 0)) }), Rotation = 0, Parent = hueBar })
		hueDot = create("Frame", { BackgroundColor3 = Color3.fromRGB(255, 255, 255), BorderSizePixel = 0, AnchorPoint = Vector2.new(0.5, 0.5), Position = UDim2.fromScale(0, 0.5), Size = UDim2.fromOffset(6, 14), ZIndex = 72, Parent = hueBar })
		create("UICorner", { CornerRadius = UDim.new(1, 0), Parent = hueDot })
		create("UIStroke", { Color = Color3.fromRGB(0, 0, 0), Thickness = 1, Transparency = 0.4, Parent = hueDot })

		local hexFrame = create("Frame", { BackgroundColor3 = T.element, BackgroundTransparency = 0, BorderSizePixel = 0, Position = UDim2.fromOffset(14, 134), Size = UDim2.fromOffset(122, 26), ZIndex = 71, Parent = popup })
		create("UICorner", { CornerRadius = UDim.new(0, 6), Parent = hexFrame })
		create("UIStroke", { Color = T.stroke, Thickness = 1, Transparency = 0.2, Parent = hexFrame })
		hexBox = create("TextBox", { BackgroundTransparency = 1, Position = UDim2.fromOffset(8, 0), Size = UDim2.new(1, -16, 1, 0), Font = font_of(win.FontName, true), TextSize = 12, TextColor3 = T.text, Text = to_hex(color), ClearTextOnFocus = false, ZIndex = 72, Parent = hexFrame })
		preview = create("Frame", { BackgroundColor3 = color, BorderSizePixel = 0, Position = UDim2.fromOffset(146, 134), Size = UDim2.fromOffset(36, 26), ZIndex = 71, Parent = popup })
		create("UICorner", { CornerRadius = UDim.new(0, 6), Parent = preview })
		create("UIStroke", { Color = T.stroke, Thickness = 1, Transparency = 0.2, Parent = preview })

		hexBox.FocusLost:Connect(function()
			local parsed_ok, parsed = pcall(from_hex, hexBox.Text)
			if parsed_ok and parsed then apply_color(parsed, false) else hexBox.Text = to_hex(color) end
		end)
		sv.InputBegan:Connect(function(input)
			if is_click(input) and open then
				dragging = "sv"
				update_from_input(input.Position)
			end
		end)
		hueBar.InputBegan:Connect(function(input)
			if is_click(input) and open then
				dragging = "hue"
				update_from_input(input.Position)
			end
		end)
		paint_sv()
	end

	swatch.MouseButton1Click:Connect(function()
		if open then open = false; popup.Visible = false; return end
		if win._open_picker and win._open_picker ~= popup then pcall(win._open_picker) end
		ensure_popup()
		local px = swatch.AbsolutePosition.X - parent.AbsolutePosition.X - 124
		local py = swatch.AbsolutePosition.Y - parent.AbsolutePosition.Y - 54
		local visW = parent.Parent and parent.Parent.AbsoluteSize.X or parent.AbsoluteSize.X
		px = math.clamp(px, 4, math.max(4, visW - 202))
		py = math.max(4, py)
		popup.Position = UDim2.fromOffset(px, py)
		popup.Visible = true
		open = true
		win._open_picker = popup
		win:_play("click")
	end)
	swatch.MouseEnter:Connect(function() win:_play("hover"); tween(swatchStroke, 0.14, { Color = accent, Transparency = 0 }, "QuadOut") end)
	swatch.MouseLeave:Connect(function() tween(swatchStroke, 0.14, { Color = T.stroke, Transparency = 0.15 }, "QuadOut") end)

	function update_from_input(pos)
		if not popup then return end
		if dragging == "sv" then
			ss = clamp01((pos.X - sv.AbsolutePosition.X) / math.max(1, sv.AbsoluteSize.X))
			vv = 1 - clamp01((pos.Y - sv.AbsolutePosition.Y) / math.max(1, sv.AbsoluteSize.Y))
			apply_color(hsv_to_rgb(hh, ss, vv), false)
		elseif dragging == "hue" then
			local f = clamp01((pos.X - hueBar.AbsolutePosition.X) / math.max(1, hueBar.AbsoluteSize.X))
			hh = f * 360
			apply_color(hsv_to_rgb(hh, ss, vv), false)
		end
	end
	win._conns[#win._conns + 1] = UserInputService.InputChanged:Connect(function(input)
		if dragging and (input.UserInputType == Enum.UserInputType.MouseMovement or input.UserInputType == Enum.UserInputType.Touch) then
			update_from_input(input.Position)
		end
	end)
	win._conns[#win._conns + 1] = UserInputService.InputEnded:Connect(function(input)
		if dragging and (input.UserInputType == Enum.UserInputType.MouseButton1 or input.UserInputType == Enum.UserInputType.Touch) then dragging = nil end
	end)

	local function set(v, silent)
		if typeof(v) == "Color3" then apply_color(v, silent) else apply_color(from_hex(tostring(v or ""), color), silent) end
	end
	return { frame = frame, height = h, set = set, get = function() return color end }
end

-- ===========================================================================
-- Extended controls (checkbox, radio, segmented, multi select, tags, stepper …)
-- ===========================================================================

Builders.checkbox = function(win, el, parent)
	local T, p = win.Theme, el.props
	local accent = accent_of(win, el)
	local h = 54
	local frame = new_row(win, el, parent, h, { transparency = 0.1 })
	add_pair(win, el, frame, 14, 11, 54, p.label or "Checkbox", p.desc, nil)
	local box = create("Frame", { Name = "Box", BackgroundColor3 = T.surface, BorderSizePixel = 0, AnchorPoint = Vector2.new(1, 0.5), Position = UDim2.new(1, -14, 0.5, 0), Size = UDim2.fromOffset(22, 22), ZIndex = 4, Parent = frame })
	create("UICorner", { CornerRadius = UDim.new(0, 6), Parent = box })
	local boxStroke = create("UIStroke", { Color = T.stroke, Thickness = 1.4, Transparency = 0.05, Parent = box })
	local tick = create("Frame", { Name = "Tick", BackgroundColor3 = T.accentInk, BorderSizePixel = 0, AnchorPoint = Vector2.new(0.5, 0.5), Position = UDim2.fromScale(0.5, 0.5), Size = UDim2.fromOffset(8, 8), Rotation = 45, ZIndex = 5, Visible = false, Parent = box })
	create("UICorner", { CornerRadius = UDim.new(0, 2), Parent = tick })
	local checked = p.checked == true
	if el.bind and el.bind ~= "" and win.Config[el.bind] ~= nil then checked = win.Config[el.bind] == true end
	local function render(on)
		if on then
			box.BackgroundColor3 = accent
			boxStroke.Color = accent
			tick.Visible = true
		else
			box.BackgroundColor3 = T.surface
			boxStroke.Color = T.stroke
			tick.Visible = false
		end
	end
	render(checked)
	local function set(v, silent)
		local nv = v == true
		if nv == checked and silent then return end
		checked = nv
		render(checked)
		if not silent then
			win:_play(checked and "toggleOn" or "toggleOff")
			win:_emit(el, checked)
		end
	end
	frame.MouseEnter:Connect(function() tween(frame, 0.15, { BackgroundColor3 = T.elementHover }, "QuadOut") end)
	frame.MouseLeave:Connect(function() tween(frame, 0.15, { BackgroundColor3 = T.element }, "QuadOut") end)
	frame.InputBegan:Connect(function(input)
		if is_click(input) then set(not checked, false) end
	end)
	return { frame = frame, height = h, set = set, get = function() return checked end }
end

Builders.radiogroup = function(win, el, parent)
	local T, p = win.Theme, el.props
	local accent = accent_of(win, el)
	local options = type(p.options) == "table" and p.options or {}
	if #options == 0 then options = { "Option 1" } end
	local has_label = p.label and p.label ~= ""
	local inline = p.inline == true
	local top = has_label and 32 or 12
	local rows = inline and 1 or #options
	local h = top + rows * 28 + 8
	local frame = new_row(win, el, parent, h, { transparency = 0.1 })
	if has_label then add_pair(win, el, frame, 14, 10, 20, p.label, nil, nil) end
	local value = tostring(p.default or options[1])
	if el.bind and el.bind ~= "" and type(win.Config[el.bind]) == "string" and win.Config[el.bind] ~= "" then value = win.Config[el.bind] end
	local buttons = {}
	local function paint()
		for _, b in ipairs(buttons) do
			local on = b.text == value
			b.dot.BackgroundColor3 = on and accent or T.surface
			b.dotInner.Visible = on
			b.label.TextColor3 = on and T.text or T.muted
			b.label.Font = font_of(win.FontName, on)
		end
	end
	local function set(v, silent)
		local sv = tostring(v)
		local ok = false
		for _, o in ipairs(options) do if tostring(o) == sv then ok = true break end end
		if not ok or sv == value then return end
		value = sv
		paint()
		if not silent then win:_play("click"); win:_emit(el, value) end
	end
	for i, opt in ipairs(options) do
		local text = tostring(opt)
		local btn = create("TextButton", { Name = "Opt" .. tostring(i), Text = "", AutoButtonColor = false, BackgroundColor3 = T.elementHover, BackgroundTransparency = 1, BorderSizePixel = 0, Position = inline and UDim2.new((i - 1) / #options, 0, 0, top) or UDim2.fromOffset(14, top + (i - 1) * 28), Size = inline and UDim2.new(1 / #options, 0, 0, 26) or UDim2.new(1, -28, 0, 26), ZIndex = 4, Parent = frame })
		local dot = create("Frame", { BackgroundColor3 = T.surface, BorderSizePixel = 0, AnchorPoint = Vector2.new(0, 0.5), Position = UDim2.new(0, 2, 0.5, 0), Size = UDim2.fromOffset(16, 16), ZIndex = 5, Parent = btn })
		create("UICorner", { CornerRadius = UDim.new(1, 0), Parent = dot })
		create("UIStroke", { Color = T.stroke, Thickness = 1.4, Transparency = 0.05, Parent = dot })
		local dotInner = create("Frame", { BackgroundColor3 = accent, BorderSizePixel = 0, AnchorPoint = Vector2.new(0.5, 0.5), Position = UDim2.fromScale(0.5, 0.5), Size = UDim2.fromOffset(7, 7), ZIndex = 6, Visible = false, Parent = dot })
		create("UICorner", { CornerRadius = UDim.new(1, 0), Parent = dotInner })
		local label = create("TextLabel", { BackgroundTransparency = 1, Position = UDim2.fromOffset(26, 0), Size = UDim2.new(1, -28, 1, 0), Font = font_of(win.FontName), TextSize = 13, TextColor3 = T.muted, Text = text, TextXAlignment = Enum.TextXAlignment.Left, TextTruncate = Enum.TextTruncate.AtEnd, ZIndex = 5, Parent = btn })
		btn.MouseEnter:Connect(function() win:_play("hover"); btn.BackgroundTransparency = 0.6 end)
		btn.MouseLeave:Connect(function() btn.BackgroundTransparency = 1 end)
		btn.MouseButton1Click:Connect(function() set(text, false) end)
		table.insert(buttons, { text = text, dot = dot, dotInner = dotInner, label = label })
	end
	paint()
	return { frame = frame, height = h, set = set, get = function() return value end }
end

Builders.segmented = function(win, el, parent)
	local T, p = win.Theme, el.props
	local accent = accent_of(win, el)
	local options = type(p.options) == "table" and p.options or {}
	if #options == 0 then options = { "Option 1" } end
	local h = 56
	local frame = new_row(win, el, parent, h, { transparency = 0.1 })
	add_pair(win, el, frame, 14, 19, 204, p.label or "Segmented", nil, nil)
	local seg_w = 180
	local track = darken(T.element, 0.2)
	local seg = create("Frame", { Name = "Seg", BackgroundColor3 = track, BorderSizePixel = 0, AnchorPoint = Vector2.new(1, 0.5), Position = UDim2.new(1, -12, 0.5, 0), Size = UDim2.fromOffset(seg_w, 32), ZIndex = 4, Parent = frame })
	create("UICorner", { CornerRadius = UDim.new(0, math.min(10, T.radius)), Parent = seg })
	local value = tostring(p.default or options[1])
	if el.bind and el.bind ~= "" and type(win.Config[el.bind]) == "string" and win.Config[el.bind] ~= "" then value = win.Config[el.bind] end
	local buttons = {}
	local function paint()
		for _, b in ipairs(buttons) do
			local on = b.text == value
			b.btn.BackgroundColor3 = on and accent or track
			b.btn.BackgroundTransparency = on and 0 or 1
			b.label.TextColor3 = on and T.accentInk or T.muted
			b.label.Font = font_of(win.FontName, on)
		end
	end
	local function set(v, silent)
		local sv = tostring(v)
		local ok = false
		for _, o in ipairs(options) do if tostring(o) == sv then ok = true break end end
		if not ok or sv == value then return end
		value = sv
		paint()
		if not silent then win:_play("click"); win:_emit(el, value) end
	end
	local bw = math.floor(seg_w / #options)
	for i, opt in ipairs(options) do
		local text = tostring(opt)
		local btn = create("TextButton", { Name = "Opt" .. tostring(i), Text = "", AutoButtonColor = false, BackgroundColor3 = accent, BackgroundTransparency = 1, BorderSizePixel = 0, Position = UDim2.fromOffset((i - 1) * bw + 2, 2), Size = UDim2.fromOffset(bw - 4, 28), ZIndex = 5, Parent = seg })
		create("UICorner", { CornerRadius = UDim.new(0, math.min(8, T.radius)), Parent = btn })
		local label = create("TextLabel", { BackgroundTransparency = 1, Size = UDim2.fromScale(1, 1), Font = font_of(win.FontName), TextSize = 11, TextColor3 = T.muted, Text = text, TextXAlignment = Enum.TextXAlignment.Center, TextTruncate = Enum.TextTruncate.AtEnd, ZIndex = 6, Parent = btn })
		btn.MouseButton1Click:Connect(function() set(text, false) end)
		btn.MouseEnter:Connect(function() win:_play("hover") end)
		table.insert(buttons, { text = text, btn = btn, label = label })
	end
	paint()
	return { frame = frame, height = h, set = set, get = function() return value end }
end

Builders.multiselect = function(win, el, parent)
	local T, p = win.Theme, el.props
	local accent = accent_of(win, el)
	local options = type(p.options) == "table" and p.options or {}
	if #options == 0 then options = { "Option 1" } end
	local h = 58
	local frame = new_row(win, el, parent, h, { transparency = 0.1 })
	add_pair(win, el, frame, 14, 11, 172, p.label or "Multi select", nil, nil)
	local box = create("TextButton", { Name = "Box", Text = "", AutoButtonColor = false, BackgroundColor3 = T.surface, BackgroundTransparency = 0.05, BorderSizePixel = 0, Position = UDim2.new(1, -158, 0.5, -16), Size = UDim2.fromOffset(144, 32), ZIndex = 4, Parent = frame })
	create("UICorner", { CornerRadius = UDim.new(0, math.min(10, T.radius)), Parent = box })
	local boxStroke = create("UIStroke", { Color = T.stroke, Thickness = 1, Transparency = 0.2, Parent = box })
	local summary = create("TextLabel", { BackgroundTransparency = 1, Position = UDim2.fromOffset(10, 0), Size = UDim2.new(1, -32, 1, 0), Font = font_of(win.FontName), TextSize = 12, TextColor3 = T.text, TextXAlignment = Enum.TextXAlignment.Left, TextTruncate = Enum.TextTruncate.AtEnd, ZIndex = 5, Parent = box })
	local chevron = create("TextLabel", { BackgroundTransparency = 1, Position = UDim2.new(1, -24, 0.5, -8), Size = UDim2.fromOffset(16, 16), Font = font_of(win.FontName, true), TextSize = 12, TextColor3 = T.muted, Text = "v", ZIndex = 5, Parent = box })

	local selected = {}
	local allowed = {}
	for _, o in ipairs(options) do allowed[tostring(o)] = true end
	local function load_defaults(src)
		selected = {}
		if type(src) == "table" then
			for _, v in ipairs(src) do if allowed[tostring(v)] then selected[tostring(v)] = true end end
		end
	end
	if el.bind and el.bind ~= "" and type(win.Config[el.bind]) == "table" then load_defaults(win.Config[el.bind]) else load_defaults(p.default) end
	local function values()
		local out = {}
		for _, o in ipairs(options) do local t = tostring(o); if selected[t] then table.insert(out, t) end end
		return out
	end
	local function refresh()
		local list = values()
		if #list == 0 then summary.Text = "None" elseif #list == 1 then summary.Text = list[1] else summary.Text = tostring(#list) .. " selected" end
		summary.TextColor3 = (#list == 0) and T.muted or T.text
	end
	refresh()

	local list, listScroll, searchBox, optButtons
	local open = false
	local function close()
		if not open then return end
		open = false
		if list then list.Visible = false end
		boxStroke.Color = T.stroke
		boxStroke.Transparency = 0.2
		chevron.Rotation = 0
		if win._open_dropdown == close then win._open_dropdown = nil end
	end
	local function paint_options()
		if not optButtons then return end
		for _, o in ipairs(optButtons) do
			local on = selected[o.text] == true
			o.check.BackgroundColor3 = on and accent or T.surface
			o.checkMark.Visible = on
			o.label.TextColor3 = on and T.text or T.muted
		end
	end
	local function set(v, silent)
		if type(v) ~= "table" then return end
		load_defaults(v)
		refresh()
		paint_options()
		if not silent then win:_play("click"); win:_emit(el, values()) end
	end
	local function ensure_list()
		if list then return end
		local count = #options
		local rowH = 28
		local searchH = (p.search and true or false) and 32 or 0
		local listH = math.min(206, 10 + searchH + count * rowH)
		list = create("Frame", { Name = el.id .. "_List", BackgroundColor3 = T.surface, BorderSizePixel = 0, Size = UDim2.fromOffset(144, listH), Visible = false, ZIndex = 60, Parent = parent })
		create("UICorner", { CornerRadius = UDim.new(0, math.min(10, T.radius)), Parent = list })
		create("UIStroke", { Color = accent, Thickness = 1, Transparency = 0.35, Parent = list })
		listScroll = create("ScrollingFrame", { BackgroundTransparency = 1, BorderSizePixel = 0, Position = UDim2.fromOffset(0, 4 + searchH), Size = UDim2.new(1, 0, 1, -(8 + searchH)), CanvasSize = UDim2.new(0, 0, 0, count * rowH), ScrollBarThickness = 2, ScrollBarImageColor3 = T.stroke, ScrollingDirection = Enum.ScrollingDirection.Y, ZIndex = 61, Parent = list })
		if p.search then
			searchBox = create("TextBox", { BackgroundColor3 = T.element, BackgroundTransparency = 0.1, BorderSizePixel = 0, Position = UDim2.fromOffset(6, 6), Size = UDim2.new(1, -12, 0, 24), Font = font_of(win.FontName), TextSize = 11, TextColor3 = T.text, PlaceholderText = "Search...", PlaceholderColor3 = T.muted, Text = "", ClearTextOnFocus = false, ZIndex = 61, Parent = list })
		end
		optButtons = {}
		for i, opt in ipairs(options) do
			local text = tostring(opt)
			local ob = create("TextButton", { Name = "Opt" .. tostring(i), Text = "", AutoButtonColor = false, BackgroundColor3 = T.elementHover, BackgroundTransparency = 1, BorderSizePixel = 0, Position = UDim2.fromOffset(0, (i - 1) * rowH), Size = UDim2.new(1, 0, 0, rowH), ZIndex = 62, Parent = listScroll })
			local check = create("Frame", { BackgroundColor3 = T.surface, BorderSizePixel = 0, AnchorPoint = Vector2.new(0, 0.5), Position = UDim2.fromOffset(10, rowH / 2), Size = UDim2.fromOffset(15, 15), ZIndex = 63, Parent = ob })
			create("UICorner", { CornerRadius = UDim.new(0, 4), Parent = check })
			create("UIStroke", { Color = T.stroke, Thickness = 1.2, Transparency = 0.05, Parent = check })
			local checkMark = create("Frame", { BackgroundColor3 = T.accentInk, BorderSizePixel = 0, AnchorPoint = Vector2.new(0.5, 0.5), Position = UDim2.fromScale(0.5, 0.5), Size = UDim2.fromOffset(6, 6), Rotation = 45, ZIndex = 64, Visible = false, Parent = check })
			create("UICorner", { CornerRadius = UDim.new(0, 1), Parent = checkMark })
			local label = create("TextLabel", { BackgroundTransparency = 1, Position = UDim2.fromOffset(34, 0), Size = UDim2.new(1, -40, 1, 0), Font = font_of(win.FontName), TextSize = 12, TextColor3 = T.text, Text = text, TextXAlignment = Enum.TextXAlignment.Left, TextTruncate = Enum.TextTruncate.AtEnd, ZIndex = 63, Parent = ob })
			ob.MouseEnter:Connect(function() win:_play("hover"); ob.BackgroundTransparency = 0.35 end)
			ob.MouseLeave:Connect(function() ob.BackgroundTransparency = 1 end)
			ob.MouseButton1Click:Connect(function()
				selected[text] = (not selected[text]) or nil
				refresh()
				paint_options()
				win:_play("click")
				win:_emit(el, values())
			end)
			table.insert(optButtons, { text = text, button = ob, check = check, checkMark = checkMark, label = label })
		end
		if searchBox then
			searchBox:GetPropertyChangedSignal("Text"):Connect(function()
				local q = string.lower(searchBox.Text)
				for _, o in ipairs(optButtons) do o.button.Visible = (q == "" or string.find(string.lower(o.text), q, 1, true) ~= nil) end
			end)
		end
		paint_options()
	end
	box.MouseButton1Click:Connect(function()
		if open then close() return end
		if win._open_dropdown and win._open_dropdown ~= close then pcall(win._open_dropdown) end
		ensure_list()
		local dx = box.AbsolutePosition.X - parent.AbsolutePosition.X
		local dy = box.AbsolutePosition.Y - parent.AbsolutePosition.Y + 36
		local visW = parent.Parent and parent.Parent.AbsoluteSize.X or parent.AbsoluteSize.X
		dx = math.clamp(dx, 4, math.max(4, visW - 148))
		list.Position = UDim2.fromOffset(dx, dy)
		list.Visible = true
		open = true
		win._open_dropdown = close
		boxStroke.Color = accent
		boxStroke.Transparency = 0
		chevron.Rotation = 180
		win:_play("click")
	end)
	box.MouseEnter:Connect(function() win:_play("hover") end)
	return { frame = frame, height = h, set = set, get = function() return values() end }
end

Builders.tags = function(win, el, parent)
	local T, p = win.Theme, el.props
	local accent = accent_of(win, el)
	local options = type(p.options) == "table" and p.options or {}
	if #options == 0 then options = { "Tag" } end
	local multi = p.multi ~= false
	local has_label = p.label and p.label ~= ""
	local h = (has_label and 32 or 12) + 34 + 8
	local frame = new_row(win, el, parent, h, { transparency = 0.1 })
	if has_label then add_pair(win, el, frame, 14, 10, 20, p.label, nil, nil) end
	local strip = create("ScrollingFrame", { Name = "Strip", BackgroundTransparency = 1, BorderSizePixel = 0, Position = UDim2.fromOffset(14, has_label and 34 or 14), Size = UDim2.new(1, -28, 0, 28), CanvasSize = UDim2.new(0, 0, 0, 28), ScrollingDirection = Enum.ScrollingDirection.X, ScrollBarThickness = 0, ClipsDescendants = true, ZIndex = 4, Parent = frame })
	local selected = {}
	local allowed = {}
	for _, o in ipairs(options) do allowed[tostring(o)] = true end
	local function load_defaults(src)
		selected = {}
		if type(src) == "table" then
			for _, v in ipairs(src) do if allowed[tostring(v)] then selected[tostring(v)] = true end end
		elseif type(src) == "string" and allowed[src] then
			selected[src] = true
		end
	end
	if el.bind and el.bind ~= "" and win.Config[el.bind] ~= nil then load_defaults(win.Config[el.bind]) else load_defaults(p.default) end
	local chips = {}
	local function getval()
		if multi then
			local out = {}
			for _, o in ipairs(options) do local t = tostring(o); if selected[t] then table.insert(out, t) end end
			return out
		end
		for _, o in ipairs(options) do if selected[tostring(o)] then return tostring(o) end end
		return ""
	end
	local function paint()
		local x = 0
		for _, c in ipairs(chips) do
			local on = selected[c.text] == true
			c.btn.BackgroundColor3 = on and accent or T.surface
			c.btn.BackgroundTransparency = on and 0 or 0.15
			c.label.TextColor3 = on and T.accentInk or T.muted
			c.btn.Position = UDim2.fromOffset(x, 0)
			x = x + c.w + 6
		end
		strip.CanvasSize = UDim2.new(0, math.max(0, x), 0, 28)
	end
	local function set(v, silent)
		load_defaults(v)
		paint()
		if not silent then win:_play("click"); win:_emit(el, getval()) end
	end
	for i, opt in ipairs(options) do
		local text = tostring(opt)
		local w = 22 + math.floor(#text * 6.8)
		local btn = create("TextButton", { Name = "Tag" .. tostring(i), Text = "", AutoButtonColor = false, BackgroundColor3 = T.surface, BorderSizePixel = 0, Position = UDim2.fromOffset(0, 0), Size = UDim2.fromOffset(w, 28), ZIndex = 5, Parent = strip })
		create("UICorner", { CornerRadius = UDim.new(1, 0), Parent = btn })
		create("UIStroke", { Color = T.stroke, Thickness = 1, Transparency = 0.35, Parent = btn })
		local label = create("TextLabel", { BackgroundTransparency = 1, Size = UDim2.fromScale(1, 1), Font = font_of(win.FontName, true), TextSize = 11, TextColor3 = T.muted, Text = text, ZIndex = 6, Parent = btn })
		btn.MouseButton1Click:Connect(function()
			if multi then
				selected[text] = (not selected[text]) or nil
			else
				selected = {}
				selected[text] = true
			end
			paint()
			win:_play("click")
			win:_emit(el, getval())
		end)
		btn.MouseEnter:Connect(function() win:_play("hover") end)
		table.insert(chips, { text = text, btn = btn, label = label, w = w })
	end
	paint()
	return { frame = frame, height = h, set = set, get = getval }
end

Builders.stepper = function(win, el, parent)
	local T, p = win.Theme, el.props
	local accent = accent_of(win, el)
	local h = 52
	local frame = new_row(win, el, parent, h, { transparency = 0.1 })
	add_pair(win, el, frame, 14, 16, 154, p.label or "Number", nil, nil)
	local minV = tonumber(p.min) or 0
	local maxV = tonumber(p.max) or 100
	if maxV < minV then maxV = minV end
	local step = tonumber(p.step) or 1
	if step <= 0 then step = 1 end
	local suffix = tostring(p.suffix or "")
	local value = tonumber(p.value) or minV
	if el.bind and el.bind ~= "" and type(win.Config[el.bind]) == "number" then value = win.Config[el.bind] end
	local function quant(v)
		local n = math.clamp(tonumber(v) or minV, minV, maxV)
		n = minV + math.floor((n - minV) / step + 0.5) * step
		n = math.clamp(n, minV, maxV)
		return math.floor(n * 10000 + 0.5) / 10000
	end
	value = quant(value)
	local valueLabel = create("TextLabel", { Name = "Value", BackgroundTransparency = 1, AnchorPoint = Vector2.new(1, 0.5), Position = UDim2.new(1, -48, 0.5, 0), Size = UDim2.fromOffset(58, 28), Font = font_of(win.FontName, true), TextSize = 12, TextColor3 = accent, TextXAlignment = Enum.TextXAlignment.Center, ZIndex = 4, Parent = frame })
	local function paint()
		valueLabel.Text = fmt_number(value) .. suffix
	end
	local function mkbutton(name, x, glyph)
		local b = create("TextButton", { Name = name, Text = "", AutoButtonColor = false, BackgroundColor3 = T.surface, BackgroundTransparency = 0.05, BorderSizePixel = 0, Position = UDim2.new(1, x, 0.5, -14), Size = UDim2.fromOffset(28, 28), ZIndex = 4, Parent = frame })
		create("UICorner", { CornerRadius = UDim.new(0, math.min(8, T.radius)), Parent = b })
		create("UIStroke", { Color = T.stroke, Thickness = 1, Transparency = 0.2, Parent = b })
		create("TextLabel", { BackgroundTransparency = 1, Size = UDim2.fromScale(1, 1), Font = font_of(win.FontName, true), TextSize = 17, TextColor3 = T.text, Text = glyph, ZIndex = 5, Parent = b })
		b.MouseEnter:Connect(function() win:_play("hover"); tween(b, 0.12, { BackgroundColor3 = T.elementHover }, "QuadOut") end)
		b.MouseLeave:Connect(function() tween(b, 0.12, { BackgroundColor3 = T.surface }, "QuadOut") end)
		return b
	end
	local minus = mkbutton("Minus", -132, "-")
	local plus = mkbutton("Plus", -42, "+")
	local function set(v, silent)
		local q = quant(v)
		if q == value and silent then return end
		value = q
		paint()
		if not silent then win:_play("click"); win:_emit(el, value) end
	end
	minus.MouseButton1Click:Connect(function() set(value - step, false) end)
	plus.MouseButton1Click:Connect(function() set(value + step, false) end)
	paint()
	return { frame = frame, height = h, set = set, get = function() return value end }
end

Builders.search = function(win, el, parent)
	local T, p = win.Theme, el.props
	local accent = accent_of(win, el)
	local h = 52
	local frame = new_row(win, el, parent, h, { transparency = 0.1 })
	local box = create("Frame", { Name = "Box", BackgroundColor3 = T.surface, BackgroundTransparency = 0.1, BorderSizePixel = 0, Position = UDim2.fromOffset(10, 10), Size = UDim2.new(1, -20, 0, 32), ZIndex = 4, Parent = frame })
	create("UICorner", { CornerRadius = UDim.new(0, math.min(10, T.radius)), Parent = box })
	local boxStroke = create("UIStroke", { Color = T.stroke, Thickness = 1, Transparency = 0.2, Parent = box })
	local mark = create("Frame", { BackgroundColor3 = accent, BorderSizePixel = 0, AnchorPoint = Vector2.new(0, 0.5), Position = UDim2.new(0, 10, 0.5, 0), Size = UDim2.fromOffset(9, 9), Rotation = 45, ZIndex = 5, Parent = box })
	create("UICorner", { CornerRadius = UDim.new(0, 3), Parent = mark })
	local tb = create("TextBox", { BackgroundTransparency = 1, Position = UDim2.fromOffset(27, 0), Size = UDim2.new(1, -37, 1, 0), Font = font_of(win.FontName), TextSize = 12, TextColor3 = T.text, PlaceholderText = tostring(p.placeholder or "Search..."), PlaceholderColor3 = T.muted, Text = "", ClearTextOnFocus = false, TextXAlignment = Enum.TextXAlignment.Left, ZIndex = 5, Parent = box })
	local value = tostring(p.default or "")
	if el.bind and el.bind ~= "" and win.Config[el.bind] ~= nil then value = tostring(win.Config[el.bind]) end
	tb.Text = value
	local function set(v, silent)
		value = tostring(v or "")
		if tb.Text ~= value then tb.Text = value end
		if not silent then win:_emit(el, value) end
	end
	tb.Focused:Connect(function() tween(boxStroke, 0.15, { Color = accent, Transparency = 0 }, "QuadOut") end)
	tb.FocusLost:Connect(function()
		tween(boxStroke, 0.15, { Color = T.stroke, Transparency = 0.2 }, "QuadOut")
		if tb.Text ~= value then
			value = tb.Text
			win:_play("click")
			win:_emit(el, value)
		end
	end)
	return { frame = frame, height = h, set = set, get = function() return value end }
end

Builders.rating = function(win, el, parent)
	local T, p = win.Theme, el.props
	local accent = accent_of(win, el)
	local maxV = math.max(2, math.floor(tonumber(p.max) or 5))
	local h = 52
	local frame = new_row(win, el, parent, h, { transparency = 0.1 })
	add_pair(win, el, frame, 14, 16, 40 + maxV * 24, p.label or "Rating", nil, nil)
	local value = math.clamp(math.floor(tonumber(p.default) or 0), 0, maxV)
	if el.bind and el.bind ~= "" and type(win.Config[el.bind]) == "number" then value = math.clamp(math.floor(win.Config[el.bind]), 0, maxV) end
	local stars = {}
	local function paint()
		for i, st in ipairs(stars) do
			local on = i <= value
			st.fill.BackgroundColor3 = on and accent or T.stroke
			st.fill.BackgroundTransparency = on and 0 or 0.35
		end
	end
	local function set(v, silent)
		local n = math.clamp(math.floor(tonumber(v) or 0), 0, maxV)
		if n == value and silent then return end
		value = n
		paint()
		if not silent then win:_play("click"); win:_emit(el, value) end
	end
	for i = 1, maxV do
		local b = create("TextButton", { Name = "Star" .. tostring(i), Text = "", AutoButtonColor = false, BackgroundColor3 = T.elementHover, BackgroundTransparency = 1, BorderSizePixel = 0, Position = UDim2.new(1, -(36 + (maxV - i) * 24), 0.5, -11), Size = UDim2.fromOffset(22, 22), ZIndex = 4, Parent = frame })
		local fill = create("Frame", { BackgroundColor3 = T.stroke, BorderSizePixel = 0, AnchorPoint = Vector2.new(0.5, 0.5), Position = UDim2.fromScale(0.5, 0.5), Size = UDim2.fromOffset(14, 14), Rotation = 45, ZIndex = 5, Parent = b })
		create("UICorner", { CornerRadius = UDim.new(0, 3), Parent = fill })
		b.MouseButton1Click:Connect(function() set(i, false) end)
		b.MouseEnter:Connect(function() win:_play("hover") end)
		table.insert(stars, { btn = b, fill = fill })
	end
	paint()
	return { frame = frame, height = h, set = set, get = function() return value end }
end

Builders.spacer = function(win, el, parent)
	local h = math.max(4, tonumber(el.props.height) or 24)
	local frame = create("Frame", { Name = el.id, BackgroundTransparency = 1, Size = UDim2.fromOffset(40, h), ZIndex = 3, Parent = parent })
	return { frame = frame, height = h }
end

Builders.keyvalue = function(win, el, parent)
	local T, p = win.Theme, el.props
	local rows = {}
	for _, line in ipairs(lines_of(p.rows or "")) do
		if line:match("%S") then table.insert(rows, line) end
	end
	if #rows == 0 then rows = { "No data | -" } end
	local has_title = p.title and p.title ~= ""
	local h = (has_title and 28 or 0) + #rows * 26 + 16
	local frame = new_row(win, el, parent, h, { transparency = 0.1 })
	local y = 10
	if has_title then
		create("TextLabel", { BackgroundTransparency = 1, Position = UDim2.fromOffset(14, 10), Size = UDim2.new(1, -28, 0, 16), Font = font_of(win.FontName, true), TextSize = 12, TextColor3 = T.text, Text = tostring(p.title), TextXAlignment = Enum.TextXAlignment.Left, ZIndex = 4, Parent = frame })
		y = 32
	end
	for i, line in ipairs(rows) do
		local cells = split_pipe(line)
		local ry = y + (i - 1) * 26
		create("TextLabel", { BackgroundTransparency = 1, Position = UDim2.fromOffset(14, ry), Size = UDim2.new(0.55, -14, 0, 24), Font = font_of(win.FontName), TextSize = 12, TextColor3 = T.muted, Text = cells[1] or "", TextXAlignment = Enum.TextXAlignment.Left, TextTruncate = Enum.TextTruncate.AtEnd, ZIndex = 4, Parent = frame })
		create("TextLabel", { BackgroundTransparency = 1, Position = UDim2.new(0.55, 0, 0, ry), Size = UDim2.new(0.45, -14, 0, 24), Font = font_of(win.FontName, true), TextSize = 12, TextColor3 = text_of(win, el), Text = cells[2] or "", TextXAlignment = Enum.TextXAlignment.Right, TextTruncate = Enum.TextTruncate.AtEnd, ZIndex = 4, Parent = frame })
		if i < #rows then
			create("Frame", { BackgroundColor3 = T.stroke, BackgroundTransparency = 0.68, BorderSizePixel = 0, Position = UDim2.new(0, 14, 0, ry + 25), Size = UDim2.new(1, -28, 0, 1), ZIndex = 4, Parent = frame })
		end
	end
	return { frame = frame, height = h }
end

Builders.table = function(win, el, parent)
	local T, p = win.Theme, el.props
	local headers = split_pipe(p.headers or "Column 1 | Column 2")
	local rows = {}
	for _, line in ipairs(lines_of(p.rows or "")) do
		if line:match("%S") then table.insert(rows, split_pipe(line)) end
	end
	local cols = math.max(1, #headers)
	for _, r in ipairs(rows) do if #r > cols then cols = #r end end
	while #headers < cols do table.insert(headers, "") end
	local has_title = p.title and p.title ~= ""
	local striped = p.striped ~= false
	if #rows == 0 then rows = { {} } end
	local h = 12 + (has_title and 24 or 0) + 26 + #rows * 26 + 8
	local frame = new_row(win, el, parent, h, { transparency = 0.1 })
	local y = 12
	if has_title then
		create("TextLabel", { BackgroundTransparency = 1, Position = UDim2.fromOffset(14, y), Size = UDim2.new(1, -28, 0, 18), Font = font_of(win.FontName, true), TextSize = 13, TextColor3 = T.text, Text = tostring(p.title), TextXAlignment = Enum.TextXAlignment.Left, ZIndex = 4, Parent = frame })
		y = y + 24
	end
	for c = 1, cols do
		create("TextLabel", { BackgroundTransparency = 1, Position = UDim2.new((c - 1) / cols, 12, 0, y), Size = UDim2.new(1 / cols, -14, 0, 22), Font = font_of(win.FontName, true), TextSize = 10, TextColor3 = T.muted, Text = string.upper(tostring(headers[c] or "")), TextXAlignment = Enum.TextXAlignment.Left, TextTruncate = Enum.TextTruncate.AtEnd, ZIndex = 4, Parent = frame })
	end
	y = y + 26
	for r, row in ipairs(rows) do
		local ry = y + (r - 1) * 26
		if striped and r % 2 == 0 then
			local bg = create("Frame", { BackgroundColor3 = T.elementHover, BackgroundTransparency = 0.6, BorderSizePixel = 0, Position = UDim2.new(0, 8, 0, ry), Size = UDim2.new(1, -16, 0, 26), ZIndex = 3, Parent = frame })
			create("UICorner", { CornerRadius = UDim.new(0, 6), Parent = bg })
		end
		for c = 1, cols do
			create("TextLabel", { BackgroundTransparency = 1, Position = UDim2.new((c - 1) / cols, 12, 0, ry), Size = UDim2.new(1 / cols, -14, 0, 26), Font = font_of(win.FontName), TextSize = 12, TextColor3 = (c == 1) and T.text or T.muted, Text = tostring(row[c] or ""), TextXAlignment = Enum.TextXAlignment.Left, TextTruncate = Enum.TextTruncate.AtEnd, ZIndex = 4, Parent = frame })
		end
	end
	return { frame = frame, height = h }
end

Builders.codeblock = function(win, el, parent)
	local T, p = win.Theme, el.props
	local code = tostring(p.code or "")
	local lines = lines_of(code)
	if #lines == 0 then lines = { "" } end
	local shown = math.min(#lines, 16)
	local h = 44 + shown * 17 + 12
	local frame = new_row(win, el, parent, h, { transparency = 0.05 })
	create("TextLabel", { BackgroundTransparency = 1, Position = UDim2.fromOffset(14, 10), Size = UDim2.new(1, -120, 0, 16), Font = font_of("RobotoMono", true), TextSize = 11, TextColor3 = T.muted, Text = tostring(p.title or "code"), TextXAlignment = Enum.TextXAlignment.Left, TextTruncate = Enum.TextTruncate.AtEnd, ZIndex = 4, Parent = frame })
	if p.lang and p.lang ~= "" then
		local pill = create("Frame", { BackgroundColor3 = mix(T.element, T.accent, 0.2), BorderSizePixel = 0, AnchorPoint = Vector2.new(1, 0), Position = UDim2.new(1, p.copy ~= false and -76 or -12, 0, 8), Size = UDim2.fromOffset(math.max(34, 16 + #tostring(p.lang) * 6), 18), ZIndex = 4, Parent = frame })
		create("UICorner", { CornerRadius = UDim.new(1, 0), Parent = pill })
		create("TextLabel", { BackgroundTransparency = 1, Size = UDim2.fromScale(1, 1), Font = font_of("RobotoMono", true), TextSize = 9, TextColor3 = accent_of(win, el), Text = string.upper(tostring(p.lang)), ZIndex = 5, Parent = pill })
	end
	if p.copy ~= false then
		local copyBtn = create("TextButton", { Name = "CopyBtn", Text = "Copy", AutoButtonColor = false, BackgroundColor3 = T.element, BackgroundTransparency = 0, BorderSizePixel = 0, AnchorPoint = Vector2.new(1, 0), Position = UDim2.new(1, -10, 0, 6), Size = UDim2.fromOffset(56, 22), Font = font_of(win.FontName, true), TextSize = 10, TextColor3 = accent_of(win, el), ZIndex = 5, Parent = frame })
		create("UICorner", { CornerRadius = UDim.new(0, 6), Parent = copyBtn })
		create("UIStroke", { Color = T.stroke, Thickness = 1, Transparency = 0.3, Parent = copyBtn })
		copyBtn.MouseButton1Click:Connect(function()
			win:_play("click")
			if setclipboard then pcall(setclipboard, code) end
			win:Notify({ title = "Copied", text = tostring(p.title or "Code") .. " copied to clipboard.", duration = 2, tone = "success" })
		end)
		copyBtn.MouseEnter:Connect(function() win:_play("hover") end)
	end
	local start_y = 34
	for i = 1, shown do
		local line = lines[i] or ""
		create("TextLabel", { BackgroundTransparency = 1, Position = UDim2.fromOffset(12, start_y + (i - 1) * 17), Size = UDim2.fromOffset(20, 16), Font = font_of("RobotoMono"), TextSize = 10, TextColor3 = darken(T.muted, 0.2), Text = tostring(i), TextXAlignment = Enum.TextXAlignment.Right, ZIndex = 4, Parent = frame })
		create("TextLabel", { BackgroundTransparency = 1, Position = UDim2.fromOffset(38, start_y + (i - 1) * 17), Size = UDim2.new(1, -50, 0, 16), Font = font_of("RobotoMono"), TextSize = 11, TextColor3 = T.text, Text = line, TextXAlignment = Enum.TextXAlignment.Left, TextTruncate = Enum.TextTruncate.AtEnd, ZIndex = 4, Parent = frame })
	end
	return { frame = frame, height = h }
end

Builders.console = function(win, el, parent)
	local T, p = win.Theme, el.props
	local lines = lines_of(tostring(p.lines or ""))
	if #lines == 0 then lines = { "" } end
	local bodyH = math.max(50, tonumber(p.height) or 120)
	local h = bodyH + 44
	local frame = new_row(win, el, parent, h, { transparency = 0.05 })
	create("TextLabel", { BackgroundTransparency = 1, Position = UDim2.fromOffset(14, 12), Size = UDim2.new(1, -90, 0, 16), Font = font_of(win.FontName, true), TextSize = 12, TextColor3 = T.text, Text = tostring(p.title or "Console"), TextXAlignment = Enum.TextXAlignment.Left, ZIndex = 4, Parent = frame })
	for i = 1, 3 do
		local dot = create("Frame", { BackgroundColor3 = i == 1 and T.accent or T.stroke, BackgroundTransparency = i == 1 and 0 or 0.2, BorderSizePixel = 0, AnchorPoint = Vector2.new(0.5, 0.5), Position = UDim2.new(1, -16 - (i - 1) * 12, 0, 20), Size = UDim2.fromOffset(7, 7), ZIndex = 4, Parent = frame })
		create("UICorner", { CornerRadius = UDim.new(1, 0), Parent = dot })
	end
	local body = create("Frame", { Name = "Body", BackgroundColor3 = darken(T.bg, 0.1), BackgroundTransparency = 0.15, BorderSizePixel = 0, Position = UDim2.fromOffset(10, 36), Size = UDim2.new(1, -20, 0, bodyH), ClipsDescendants = true, ZIndex = 4, Parent = frame })
	create("UICorner", { CornerRadius = UDim.new(0, 8), Parent = body })
	local scroll = create("ScrollingFrame", { BackgroundTransparency = 1, BorderSizePixel = 0, Size = UDim2.fromScale(1, 1), CanvasSize = UDim2.new(0, 0, 0, #lines * 18 + 10), ScrollBarThickness = 2, ScrollBarImageColor3 = T.stroke, ScrollingDirection = Enum.ScrollingDirection.Y, ZIndex = 5, Parent = body })
	local tone_map = { ok = T.success, success = T.success, info = T.accent2, warn = T.warning, warning = T.warning, error = T.danger, fail = T.danger }
	for i, line in ipairs(lines) do
		local pre, rest = string.match(line, "^%s*(%[%a+%])%s*(.*)$")
		local color = T.muted
		local prefixText, bodyText = "", line
		if pre then
			prefixText = pre
			bodyText = rest or ""
			local tag = string.lower(string.match(pre, "^%[(%a+)%]$") or "")
			color = tone_map[tag] or T.muted
		end
		local y = 6 + (i - 1) * 18
		local pw = pre and math.max(34, #prefixText * 7 + 6) or 0
		if pre then
			create("TextLabel", { BackgroundTransparency = 1, Position = UDim2.fromOffset(10, y), Size = UDim2.fromOffset(pw, 16), Font = font_of("RobotoMono", true), TextSize = 10, TextColor3 = color, Text = prefixText, TextXAlignment = Enum.TextXAlignment.Left, ZIndex = 6, Parent = scroll })
		end
		create("TextLabel", { BackgroundTransparency = 1, Position = UDim2.fromOffset(10 + pw, y), Size = UDim2.new(1, -(18 + pw), 0, 16), Font = font_of("RobotoMono"), TextSize = 11, TextColor3 = (pre and color or T.text), Text = bodyText, TextXAlignment = Enum.TextXAlignment.Left, TextTruncate = Enum.TextTruncate.AtEnd, ZIndex = 6, Parent = scroll })
	end
	return { frame = frame, height = h }
end

Builders.spinner = function(win, el, parent)
	local T, p = win.Theme, el.props
	local tone = tone_of(win, p.tone)
	local size = math.clamp(tonumber(p.size) or 20, 12, 40)
	local h = math.max(52, size + 28)
	local frame = new_row(win, el, parent, h, { transparency = 0.1 })
	local ring = create("Frame", { Name = "Ring", BackgroundTransparency = 1, AnchorPoint = Vector2.new(0, 0.5), Position = UDim2.new(0, 16, 0.5, 0), Size = UDim2.fromOffset(size, size), ZIndex = 4, Parent = frame })
	create("UICorner", { CornerRadius = UDim.new(1, 0), Parent = ring })
	create("UIStroke", { Color = tone, Thickness = 2, Transparency = 0.72, Parent = ring })
	local dot = create("Frame", { BackgroundColor3 = tone, BorderSizePixel = 0, AnchorPoint = Vector2.new(0.5, 0.5), Position = UDim2.new(0.5, 0, 0, 1), Size = UDim2.fromOffset(6, 6), ZIndex = 5, Parent = ring })
	create("UICorner", { CornerRadius = UDim.new(1, 0), Parent = dot })
	TweenService:Create(ring, TweenInfo.new(0.9, Enum.EasingStyle.Linear, Enum.EasingDirection.Out, -1), { Rotation = 360 }):Play()
	create("TextLabel", { BackgroundTransparency = 1, Position = UDim2.fromOffset(28 + size, 0), Size = UDim2.new(1, -(40 + size), 1, 0), Font = font_of(win.FontName, true), TextSize = 13, TextColor3 = T.muted, Text = tostring(p.label or "Loading..."), TextXAlignment = Enum.TextXAlignment.Left, TextTruncate = Enum.TextTruncate.AtEnd, ZIndex = 4, Parent = frame })
	return { frame = frame, height = h }
end

Builders.promo = function(win, el, parent)
	local T, p = win.Theme, el.props
	local tone = tone_of(win, p.tone)
	local ink = luminance(tone) > 0.62 and Color3.fromRGB(14, 14, 18) or Color3.fromRGB(255, 255, 255)
	local h = 118
	local frame = new_row(win, el, parent, h, { bg = mix(T.element, tone, 0.1), transparency = 0.05, stroke_color = mix(T.stroke, tone, 0.45) })
	local bar = create("Frame", { BackgroundColor3 = tone, BorderSizePixel = 0, Position = UDim2.fromOffset(0, 10), Size = UDim2.fromOffset(3, h - 20), ZIndex = 4, Parent = frame })
	create("UICorner", { CornerRadius = UDim.new(1, 0), Parent = bar })
	local tagText = string.upper(tostring(p.tag or "NEW"))
	local chip = create("Frame", { BackgroundColor3 = mix(T.element, tone, 0.3), BorderSizePixel = 0, Position = UDim2.fromOffset(16, 12), Size = UDim2.fromOffset(math.max(30, 18 + #tagText * 6.5), 18), ZIndex = 4, Parent = frame })
	create("UICorner", { CornerRadius = UDim.new(1, 0), Parent = chip })
	create("TextLabel", { BackgroundTransparency = 1, Size = UDim2.fromScale(1, 1), Font = font_of(win.FontName, true), TextSize = 9, TextColor3 = tone, Text = tagText, ZIndex = 5, Parent = chip })
	create("TextLabel", { BackgroundTransparency = 1, Position = UDim2.fromOffset(16, 34), Size = UDim2.new(1, -32, 0, 18), Font = font_of(win.FontName, true), TextSize = 14, TextColor3 = T.text, Text = tostring(p.title or "Promo"), TextXAlignment = Enum.TextXAlignment.Left, TextTruncate = Enum.TextTruncate.AtEnd, ZIndex = 4, Parent = frame })
	create("TextLabel", { BackgroundTransparency = 1, Position = UDim2.fromOffset(16, 53), Size = UDim2.new(1, -32, 0, 28), Font = font_of(win.FontName), TextSize = 11, TextColor3 = T.muted, Text = tostring(p.text or ""), TextWrapped = true, TextXAlignment = Enum.TextXAlignment.Left, TextYAlignment = Enum.TextYAlignment.Top, ZIndex = 4, Parent = frame })
	local btnText = tostring(p.button or "Open")
	local btn = create("TextButton", { Name = "PromoBtn", Text = btnText, AutoButtonColor = false, BackgroundColor3 = tone, BorderSizePixel = 0, Position = UDim2.fromOffset(16, h - 38), Size = UDim2.fromOffset(math.min(230, math.max(84, 34 + #btnText * 6.4)), 26), Font = font_of(win.FontName, true), TextSize = 11, TextColor3 = ink, ZIndex = 4, Parent = frame })
	create("UICorner", { CornerRadius = UDim.new(0, math.min(8, T.radius)), Parent = btn })
	btn.MouseEnter:Connect(function() win:_play("hover"); tween(btn, 0.12, { BackgroundColor3 = lighten(tone, 0.15) }, "QuadOut") end)
	btn.MouseLeave:Connect(function() tween(btn, 0.12, { BackgroundColor3 = tone }, "QuadOut") end)
	btn.MouseButton1Click:Connect(function() win:_play("click"); win:_fire(el.id, "Click") end)
	return { frame = frame, height = h }
end

Builders.chart = function(win, el, parent)
	local T, p = win.Theme, el.props
	local tone = tone_of(win, p.tone)
	local tone2 = (p.tone or "accent") == "accent" and T.accent2 or lighten(tone, 0.25)
	local values = {}
	for token in string.gmatch(tostring(p.values or ""), "[^,]+") do
		local n = tonumber((token:gsub("%s", "")))
		table.insert(values, n or 0)
	end
	if #values == 0 then values = { 0 } end
	local maxV = 0
	for _, v in ipairs(values) do if v > maxV then maxV = v end end
	if maxV <= 0 then maxV = 1 end
	local area = math.clamp(tonumber(p.height) or 82, 40, 200)
	local h = area + 46
	local frame = new_row(win, el, parent, h, { transparency = 0.1 })
	add_pair(win, el, frame, 14, 11, 100, p.label or "Chart", nil, nil)
	create("TextLabel", { BackgroundTransparency = 1, Position = UDim2.new(1, -100, 0, 11), Size = UDim2.fromOffset(86, 16), Font = font_of("RobotoMono", true), TextSize = 10, TextColor3 = T.muted, Text = "max " .. fmt_number(maxV) .. tostring(p.suffix or ""), TextXAlignment = Enum.TextXAlignment.Right, ZIndex = 4, Parent = frame })
	local area_frame = create("Frame", { Name = "Bars", BackgroundTransparency = 1, Position = UDim2.fromOffset(14, 36), Size = UDim2.new(1, -28, 0, area), ZIndex = 4, Parent = frame })
	local n = #values
	for i, v in ipairs(values) do
		local frac = math.clamp(v / maxV, 0.02, 1)
		local bar = create("Frame", { BackgroundColor3 = tone, BorderSizePixel = 0, AnchorPoint = Vector2.new(0, 1), Position = UDim2.new((i - 1) / n, 0, 1, 0), Size = UDim2.new(1 / n, -6, frac, 0), ZIndex = 5, Parent = area_frame })
		create("UICorner", { CornerRadius = UDim.new(0, 4), Parent = bar })
		create("UIGradient", { Color = ColorSequence.new({ ColorSequenceKeypoint.new(0, tone2), ColorSequenceKeypoint.new(1, tone) }), Rotation = 90, Parent = bar })
	end
	return { frame = frame, height = h }
end

-- ===========================================================================
-- Window assembly
-- ===========================================================================

local function build_window(win)
	local spec, T = win.Spec, win.Theme
	local W = spec.window or {}
	local width = tonumber(W.width) or 780
	local height = tonumber(W.height) or 530
	local topH = tonumber(W.topbarHeight) or 62
	local sideW = tonumber(W.sidebarWidth) or 178
	win.W, win.H, win.TopH, win.SideW = width, height, topH, sideW

	local gui = create("ScreenGui", { Name = "VantaUI_" .. tostring(math.random(1000, 9999)), ResetOnSpawn = false, IgnoreGuiInset = true, ZIndexBehavior = Enum.ZIndexBehavior.Sibling, DisplayOrder = 100 })
	local parented = pcall(function()
		if gethui then gui.Parent = gethui() else gui.Parent = game:GetService("CoreGui") end
	end)
	if not gui.Parent then pcall(function() gui.Parent = LocalPlayer:WaitForChild("PlayerGui") end) end
	win.Gui = gui

	local root = create("Frame", { Name = "VantaRoot", BackgroundTransparency = 1, BorderSizePixel = 0, Size = UDim2.fromOffset(width, height), Position = UDim2.new(0.5, 0, 0.5, 0), AnchorPoint = Vector2.new(0.5, 0.5), ZIndex = 1, Parent = gui })
	win.Root = root
	win._bases[root] = root.Position

	local shadow = create("Frame", { Name = "Shadow", BackgroundColor3 = Color3.fromRGB(0, 0, 0), BackgroundTransparency = 0.5, BorderSizePixel = 0, Size = UDim2.fromScale(1, 1), Position = UDim2.fromOffset(0, 10), ZIndex = 0, Parent = root })
	create("UICorner", { CornerRadius = UDim.new(0, math.max(0, T.radius)), Parent = shadow })

	local main = create("Frame", { Name = "Main", BackgroundColor3 = T.bg, BorderSizePixel = 0, Size = UDim2.fromScale(1, 1), ClipsDescendants = true, ZIndex = 1, Parent = root })
	win.Main = main
	create("UICorner", { CornerRadius = UDim.new(0, math.max(0, T.radius)), Parent = main })
	local mainStroke = create("UIStroke", { Color = T.accent, Thickness = 1.4, Transparency = clamp01(1 - (tonumber(W.glow) or 0.5) * 0.68), Parent = main })
	win.MainStroke = mainStroke

	if W.background and W.background ~= "" then
		create("ImageLabel", { BackgroundTransparency = 1, Size = UDim2.fromScale(1, 1), Image = resolve_asset(W.background), ScaleType = Enum.ScaleType.Crop, ImageTransparency = 0.5, ZIndex = 1, Parent = main })
	end

	-- Topbar ----------------------------------------------------------------
	local top = create("Frame", { Name = "Topbar", BackgroundColor3 = T.panel, BackgroundTransparency = 0.55, BorderSizePixel = 0, Size = UDim2.new(1, 0, 0, topH), ZIndex = 5, Parent = main })
	create("Frame", { Name = "Hairline", BackgroundColor3 = T.stroke, BackgroundTransparency = 0.45, BorderSizePixel = 0, Position = UDim2.new(0, 0, 1, -1), Size = UDim2.new(1, 0, 0, 1), ZIndex = 6, Parent = top })
	if W.showAccent ~= false then
		local bar = create("Frame", { Name = "AccentLine", BackgroundColor3 = T.accent, BorderSizePixel = 0, Size = UDim2.new(1, 0, 0, 2), ZIndex = 7, Parent = top })
		create("UIGradient", { Color = ColorSequence.new({ ColorSequenceKeypoint.new(0, T.accent), ColorSequenceKeypoint.new(1, T.accent2) }), Rotation = 0, Parent = bar })
	end

	local right = 14
	local function place_right(w)
		local x = -(right + w)
		right = right + w + 8
		return x
	end

	if W.showClose ~= false then
		local x = place_right(32)
		local btn = create("TextButton", { Name = "Close", Text = "", AutoButtonColor = false, BackgroundColor3 = T.element, BackgroundTransparency = 0.35, Position = UDim2.new(1, x, 0.5, -16), Size = UDim2.fromOffset(32, 32), ZIndex = 7, Parent = top })
		create("UICorner", { CornerRadius = UDim.new(0, math.min(10, T.radius)), Parent = btn })
		for _, rot in ipairs({ 45, -45 }) do
			local barX = create("Frame", { BackgroundColor3 = T.muted, BorderSizePixel = 0, Size = UDim2.fromOffset(12, 2), AnchorPoint = Vector2.new(0.5, 0.5), Position = UDim2.fromScale(0.5, 0.5), Rotation = rot, ZIndex = 8, Parent = btn })
			create("UICorner", { CornerRadius = UDim.new(1, 0), Parent = barX })
		end
		local bg0 = T.element
		btn.MouseEnter:Connect(function() tween(btn, 0.15, { BackgroundColor3 = T.danger, BackgroundTransparency = 0.1 }, "QuadOut") end)
		btn.MouseLeave:Connect(function() tween(btn, 0.15, { BackgroundColor3 = bg0, BackgroundTransparency = 0.35 }, "QuadOut") end)
		btn.MouseButton1Click:Connect(function() win:Hide() end)
	end

	if W.showMinimize ~= false then
		local x = place_right(32)
		local btn = create("TextButton", { Name = "Minimize", Text = "", AutoButtonColor = false, BackgroundColor3 = T.element, BackgroundTransparency = 0.35, Position = UDim2.new(1, x, 0.5, -16), Size = UDim2.fromOffset(32, 32), ZIndex = 7, Parent = top })
		create("UICorner", { CornerRadius = UDim.new(0, math.min(10, T.radius)), Parent = btn })
		local barX = create("Frame", { BackgroundColor3 = T.muted, BorderSizePixel = 0, Size = UDim2.fromOffset(12, 2), AnchorPoint = Vector2.new(0.5, 0.5), Position = UDim2.fromScale(0.5, 0.5), ZIndex = 8, Parent = btn })
		create("UICorner", { CornerRadius = UDim.new(1, 0), Parent = barX })
		btn.MouseEnter:Connect(function() tween(btn, 0.15, { BackgroundTransparency = 0.1 }, "QuadOut"); tween(barX, 0.15, { BackgroundColor3 = T.text }, "QuadOut") end)
		btn.MouseLeave:Connect(function() tween(btn, 0.15, { BackgroundTransparency = 0.35 }, "QuadOut"); tween(barX, 0.15, { BackgroundColor3 = T.muted }, "QuadOut") end)
		btn.MouseButton1Click:Connect(function() win:Minimize(not win._minimized) end)
	end

	if W.showProfile ~= false then
		local chipW = 162
		local x = place_right(chipW)
		local chip = create("Frame", { Name = "ProfileChip", BackgroundColor3 = T.element, BackgroundTransparency = 0.25, Position = UDim2.new(1, x, 0.5, -18), Size = UDim2.fromOffset(chipW, 36), ZIndex = 6, Parent = top })
		create("UICorner", { CornerRadius = UDim.new(0, math.min(12, T.radius)), Parent = chip })
		create("UIStroke", { Color = T.stroke, Transparency = 0.5, Thickness = 1, Parent = chip })
		local av = create("ImageLabel", { BackgroundColor3 = mix(T.element, T.accent, 0.35), BorderSizePixel = 0, Image = "", Position = UDim2.fromOffset(4, 4), Size = UDim2.fromOffset(28, 28), ZIndex = 7, Parent = chip })
		create("UICorner", { CornerRadius = UDim.new(1, 0), Parent = av })
		local initial = create("TextLabel", { BackgroundTransparency = 1, Size = UDim2.fromScale(1, 1), Font = font_of(T.font, true), TextSize = 13, TextColor3 = T.text, Text = string.upper(string.sub(LocalPlayer.DisplayName, 1, 1)), ZIndex = 8, Parent = av })
		create("TextLabel", { BackgroundTransparency = 1, Position = UDim2.fromOffset(38, 5), Size = UDim2.new(1, -42, 0, 14), Font = font_of(T.font, true), TextSize = 12, TextColor3 = T.text, Text = LocalPlayer.DisplayName, TextXAlignment = Enum.TextXAlignment.Left, TextTruncate = Enum.TextTruncate.AtEnd, ZIndex = 7, Parent = chip })
		create("TextLabel", { BackgroundTransparency = 1, Position = UDim2.fromOffset(38, 19), Size = UDim2.new(1, -42, 0, 12), Font = font_of(T.font), TextSize = 10, TextColor3 = T.muted, Text = "@" .. LocalPlayer.Name, TextXAlignment = Enum.TextXAlignment.Left, TextTruncate = Enum.TextTruncate.AtEnd, ZIndex = 7, Parent = chip })
		task.spawn(function()
			local ok, content = pcall(function() return Players:GetUserThumbnailAsync(LocalPlayer.UserId, Enum.ThumbnailType.HeadShot, Enum.ThumbnailSize.Size100x100) end)
			if ok and type(content) == "string" and content ~= "" then
				av.Image = content
				initial.Visible = false
			end
		end)
	end

	if W.showSearch ~= false then
		local sw = 168
		local x = place_right(sw)
		local sframe = create("Frame", { Name = "SearchBox", BackgroundColor3 = T.element, BackgroundTransparency = 0.3, Position = UDim2.new(1, x, 0.5, -16), Size = UDim2.fromOffset(sw, 32), ZIndex = 6, Parent = top })
		create("UICorner", { CornerRadius = UDim.new(0, math.min(10, T.radius)), Parent = sframe })
		create("UIStroke", { Color = T.stroke, Transparency = 0.5, Thickness = 1, Parent = sframe })
		local sbox = create("TextBox", { BackgroundTransparency = 1, Position = UDim2.fromOffset(12, 0), Size = UDim2.new(1, -24, 1, 0), Font = font_of(T.font), TextSize = 12, TextColor3 = T.text, PlaceholderText = "Search elements...", PlaceholderColor3 = T.muted, Text = "", ClearTextOnFocus = false, ZIndex = 7, Parent = sframe })
		win.SearchBox = sbox
		sbox:GetPropertyChangedSignal("Text"):Connect(function()
			win:_relayout(win._activeTab, sbox.Text)
		end)
	end

	local titleY = math.max(8, topH / 2 - 22)
	create("TextLabel", { Name = "Title", BackgroundTransparency = 1, Position = UDim2.fromOffset(20, titleY), Size = UDim2.new(1, -(20 + right + 12), 0, 22), Font = font_of(T.font, true), TextSize = 17, TextColor3 = T.text, Text = tostring(W.title or "Vanta Hub"), TextXAlignment = Enum.TextXAlignment.Left, TextTruncate = Enum.TextTruncate.AtEnd, ZIndex = 7, Parent = top })
	create("TextLabel", { Name = "Subtitle", BackgroundTransparency = 1, Position = UDim2.fromOffset(20, titleY + 21), Size = UDim2.new(1, -(20 + right + 12), 0, 14), Font = font_of(T.font), TextSize = 11, TextColor3 = T.muted, Text = tostring(W.subtitle or ""), TextXAlignment = Enum.TextXAlignment.Left, TextTruncate = Enum.TextTruncate.AtEnd, ZIndex = 7, Parent = top })

	-- Dragging ----------------------------------------------------------------
	local dragging, dragStart, startPos
	top.InputBegan:Connect(function(input)
		if is_click(input) then
			dragging = true
			dragStart = input.Position
			startPos = root.Position
			input.Changed:Connect(function()
				if input.UserInputState == Enum.UserInputState.End then dragging = false end
			end)
		end
	end)
	win._conns[#win._conns + 1] = UserInputService.InputChanged:Connect(function(input)
		if dragging and (input.UserInputType == Enum.UserInputType.MouseMovement or input.UserInputType == Enum.UserInputType.Touch) then
			local delta = input.Position - dragStart
			local np = UDim2.new(startPos.X.Scale, startPos.X.Offset + delta.X, startPos.Y.Scale, startPos.Y.Offset + delta.Y)
			root.Position = np
			win._bases[root] = np
		end
	end)

	-- Sidebar -----------------------------------------------------------------
	local side = create("Frame", { Name = "Sidebar", BackgroundColor3 = T.panel, BackgroundTransparency = 0.45, BorderSizePixel = 0, Position = UDim2.fromOffset(0, topH), Size = UDim2.new(0, sideW, 1, -topH), ZIndex = 4, Parent = main })
	win.Side = side
	create("Frame", { Name = "Edge", BackgroundColor3 = T.stroke, BackgroundTransparency = 0.5, BorderSizePixel = 0, Position = UDim2.new(1, -1, 0, 0), Size = UDim2.new(0, 1, 1, 0), ZIndex = 5, Parent = side })
	create("TextLabel", { BackgroundTransparency = 1, Position = UDim2.fromOffset(16, 14), Size = UDim2.new(1, -24, 0, 12), Font = font_of(T.font, true), TextSize = 10, TextColor3 = T.muted, Text = "NAVIGATION", TextXAlignment = Enum.TextXAlignment.Left, ZIndex = 6, Parent = side })

	for index, tab in ipairs(spec.tabs or {}) do
		local y = 32 + (index - 1) * 42
		local btn = create("TextButton", { Name = "Tab_" .. tostring(tab.id), Text = "", AutoButtonColor = false, BackgroundColor3 = T.element, BackgroundTransparency = 1, BorderSizePixel = 0, Position = UDim2.fromOffset(10, y), Size = UDim2.new(1, -20, 0, 36), ZIndex = 6, Parent = side })
		create("UICorner", { CornerRadius = UDim.new(0, math.min(10, T.radius)), Parent = btn })
		local pill = create("Frame", { BackgroundColor3 = T.accent, BorderSizePixel = 0, AnchorPoint = Vector2.new(0, 0.5), Position = UDim2.fromOffset(0, 18), Size = UDim2.fromOffset(3, 16), ZIndex = 7, Parent = btn })
		create("UICorner", { CornerRadius = UDim.new(1, 0), Parent = pill })
		local dot = create("Frame", { BackgroundColor3 = T.muted, BorderSizePixel = 0, AnchorPoint = Vector2.new(0.5, 0.5), Position = UDim2.fromOffset(18, 18), Size = UDim2.fromOffset(6, 6), ZIndex = 7, Parent = btn })
		create("UICorner", { CornerRadius = UDim.new(1, 0), Parent = dot })
		local lbl = create("TextLabel", { BackgroundTransparency = 1, Position = UDim2.fromOffset(32, 0), Size = UDim2.new(1, -40, 1, 0), Font = font_of(T.font), TextSize = 13, TextColor3 = T.muted, Text = tostring(tab.name or "Tab"), TextXAlignment = Enum.TextXAlignment.Left, TextTruncate = Enum.TextTruncate.AtEnd, ZIndex = 7, Parent = btn })
		local nav = {}
		nav.refresh = function(active)
			lbl.TextColor3 = active and T.text or T.muted
			lbl.Font = font_of(T.font, active)
			pill.Visible = active
			dot.BackgroundColor3 = active and T.accent or T.muted
			btn.BackgroundTransparency = active and 0.15 or 1
		end
		btn.MouseEnter:Connect(function()
			win:_play("hover")
			if win._activeTab ~= tab.id then
				lbl.TextColor3 = T.text
				btn.BackgroundTransparency = 0.72
			end
		end)
		btn.MouseLeave:Connect(function()
			if win._activeTab ~= tab.id then
				lbl.TextColor3 = T.muted
				btn.BackgroundTransparency = 1
			end
		end)
		btn.MouseButton1Click:Connect(function() win:SelectTab(tab.id) end)
		win._nav[tab.id] = nav
	end

	if W.showFooter ~= false and W.footer and W.footer ~= "" then
		create("TextLabel", { BackgroundTransparency = 1, AnchorPoint = Vector2.new(0, 1), Position = UDim2.new(0, 16, 1, -12), Size = UDim2.new(1, -24, 0, 14), Font = font_of(T.font), TextSize = 10, TextColor3 = T.muted, Text = tostring(W.footer), TextXAlignment = Enum.TextXAlignment.Left, TextTruncate = Enum.TextTruncate.AtEnd, ZIndex = 6, Parent = side })
	end

	-- Pages -------------------------------------------------------------------
	local content = create("Frame", { Name = "Content", BackgroundTransparency = 1, BorderSizePixel = 0, Position = UDim2.fromOffset(sideW, topH), Size = UDim2.new(1, -sideW, 1, -topH), ClipsDescendants = true, ZIndex = 3, Parent = main })
	win.Content = content

	for _, tab in ipairs(spec.tabs or {}) do
		local scroll = create("ScrollingFrame", { Name = "Page_" .. tostring(tab.id), Size = UDim2.fromScale(1, 1), BackgroundTransparency = 1, BorderSizePixel = 0, CanvasSize = UDim2.new(0, 0, 0, 0), ScrollBarThickness = 2, ScrollBarImageColor3 = T.stroke, ScrollBarImageTransparency = 0.25, ScrollingDirection = Enum.ScrollingDirection.Y, ElasticBehavior = Enum.ElasticBehavior.Never, ClipsDescendants = true, Visible = false, ZIndex = 3, Parent = content })
		local page = create("Frame", { Name = "Canvas", BackgroundTransparency = 1, BorderSizePixel = 0, Size = UDim2.new(1, 0, 0, 0), Position = UDim2.fromOffset(0, 0), ZIndex = 3, Parent = scroll })
		win._bases[page] = page.Position
		local data = { id = tab.id, tab = tab, scroll = scroll, page = page, items = {} }
		win._pages[tab.id] = data
		table.insert(win._tabOrder, tab.id)
		for _, el in ipairs(tab.elements or {}) do
			local builder = Builders[el.type]
			if builder then
				local ok, res = pcall(builder, win, el, page)
				if ok and res and res.frame then
					local frame = res.frame
					frame.ZIndex = 3
					table.insert(data.items, { el = el, frame = frame, set = res.set, get = res.get, h = res.height or 48, half = (el.style and el.style.span == "half") or false })
					if res.set and el.bind and el.bind ~= "" then
						win._bound[el.bind] = win._bound[el.bind] or {}
						table.insert(win._bound[el.bind], function(v) res.set(v, true) end)
					end
					if res.set then
						win._registry[el.id] = { frame = frame, set = res.set, get = res.get, type = el.type, el = el }
					end
				else
					warn("[VantaUI] Failed to build element " .. tostring(el.id) .. " (" .. tostring(el.type) .. "): " .. tostring(res))
				end
			end
		end
	end
end

-- ===========================================================================
-- Layout
-- ===========================================================================

function Vanta:_relayout(tabId, query)
	local data = self._pages[tabId]
	if not data then return end
	local pad, gap = 20, 10
	local avail = self.W - self.SideW - pad * 2
	local half_w = math.floor((avail - gap) / 2)
	local use_halves = half_w >= 170
	local q = string.lower(query or "")
	local cursorX, cursorY, rowH = 0, 0, 0
	for _, item in ipairs(data.items) do
		local el = item.el
		local p = el.props or {}
		local hay = string.lower(table.concat({ tostring(el.type), tostring(p.label or ""), tostring(p.title or ""), tostring(p.text or ""), tostring(p.desc or ""), tostring(el.bind or "") }, " "))
		local show = q == "" or string.find(hay, q, 1, true) ~= nil
		item.frame.Visible = show
		if show then
			local px, py = 0, 0
			local w = avail
			if use_halves and item.half then
				if cursorX > 0 and cursorX + half_w > avail + 1 then
					cursorY = cursorY + rowH + gap
					rowH = 0
					cursorX = 0
				end
				px = cursorX
				py = cursorY
				w = half_w
				cursorX = cursorX + half_w + gap
				if item.h > rowH then rowH = item.h end
			else
				if rowH > 0 then
					cursorY = cursorY + rowH + gap
					rowH = 0
					cursorX = 0
				end
				px = 0
				py = cursorY
				cursorY = cursorY + item.h + gap
			end
			local pos = UDim2.fromOffset(pad + px, 16 + py)
			item.frame.Position = pos
			item.frame.Size = UDim2.fromOffset(w, item.h)
			self._bases[item.frame] = pos
		end
	end
	local total = cursorY
	if rowH > 0 then total = cursorY + rowH + gap end
	local canvasH = math.max(40, total - gap + 28)
	data.scroll.CanvasSize = UDim2.new(0, 0, 0, canvasH)
	data.page.Size = UDim2.new(1, 0, 0, canvasH)
end

-- ===========================================================================
-- Animations
-- ===========================================================================

function Vanta:_set_prop(frame, prop, v, base, scaleObj)
	if prop == "opacity" then
		local tr = 1 - clamp01(v)
		for _, d in ipairs(frame:GetDescendants()) do
			local cls = d.ClassName
			if cls == "Frame" or cls == "ScrollingFrame" then
				pcall(function() d.BackgroundTransparency = tr end)
			elseif cls == "TextButton" then
				pcall(function() d.BackgroundTransparency = tr; d.TextTransparency = tr end)
			elseif cls == "TextLabel" or cls == "TextBox" then
				pcall(function() d.TextTransparency = tr end)
			elseif cls == "ImageLabel" or cls == "ImageButton" then
				pcall(function() d.ImageTransparency = tr end)
			elseif cls == "UIStroke" then
				pcall(function() d.Transparency = math.max(tr, 0.55) end)
			end
		end
	elseif prop == "offsetY" then
		frame.Position = base + UDim2.fromOffset(0, v)
	elseif prop == "offsetX" then
		frame.Position = base + UDim2.fromOffset(v, 0)
	elseif prop == "scale" then
		if scaleObj then scaleObj.Scale = v end
	elseif prop == "rotation" then
		frame.Rotation = v
	elseif prop == "glow" then
		local st = frame:FindFirstChildOfClass("UIStroke")
		if st then st.Transparency = clamp01(1 - v) end
	end
end

function Vanta:_tween_prop(frame, prop, target, info, base, scaleObj)
	local ok = pcall(function()
		if prop == "opacity" then
			local tr = 1 - clamp01(target)
			for _, d in ipairs(frame:GetDescendants()) do
				local cls = d.ClassName
				if cls == "Frame" or cls == "ScrollingFrame" or cls == "ImageButton" then
					TweenService:Create(d, info, { BackgroundTransparency = tr }):Play()
				elseif cls == "ImageLabel" then
					TweenService:Create(d, info, { ImageTransparency = tr }):Play()
				elseif cls == "TextButton" then
					TweenService:Create(d, info, { BackgroundTransparency = tr, TextTransparency = tr }):Play()
				elseif cls == "TextLabel" or cls == "TextBox" then
					TweenService:Create(d, info, { TextTransparency = tr }):Play()
				elseif cls == "UIStroke" then
					TweenService:Create(d, info, { Transparency = math.max(tr, 0.55) }):Play()
				end
			end
		elseif prop == "offsetY" then
			TweenService:Create(frame, info, { Position = base + UDim2.fromOffset(0, target) }):Play()
		elseif prop == "offsetX" then
			TweenService:Create(frame, info, { Position = base + UDim2.fromOffset(target, 0) }):Play()
		elseif prop == "scale" then
			if scaleObj then TweenService:Create(scaleObj, info, { Scale = target }):Play() end
		elseif prop == "rotation" then
			TweenService:Create(frame, info, { Rotation = target }):Play()
		elseif prop == "glow" then
			local st = frame:FindFirstChildOfClass("UIStroke")
			if st then TweenService:Create(st, info, { Transparency = clamp01(1 - target) }):Play() end
		end
	end)
	return ok
end

function Vanta:_run_anim(frame, anim, reverse)
	local tracks = anim and anim.tracks
	if not tracks or not tracks[1] then return end
	local duration = tonumber(anim.duration) or 0.4
	local delay = tonumber(anim.delay) or 0
	local base = self._bases[frame] or frame.Position
	local scaleObj = frame:FindFirstChild("VantaScale")
	for _, track in ipairs(tracks) do
		local prop = track.prop
		local keys = track.keys or {}
		if prop == "scale" and not scaleObj then
			scaleObj = create("UIScale", { Name = "VantaScale", Scale = 1, Parent = frame })
		end
		local list = {}
		for i = 1, #keys do
			local k = keys[i]
			local t = tonumber(k.t) or 0
			if reverse then t = math.max(0, duration - t) end
			list[#list + 1] = { t = t, v = tonumber(k.v) or 0, ease = k.ease }
		end
		if reverse then
			local rk = {}
			for i = #list, 1, -1 do rk[#rk + 1] = list[i] end
			list = rk
		end
		table.sort(list, function(a, b) return a.t < b.t end)
		local first = list[1]
		pcall(function() self:_set_prop(frame, prop, first.v, base, scaleObj) end)
		for i = 1, #list - 1 do
			local a, b = list[i], list[i + 1]
			local span = math.max(0.01, b.t - a.t)
			local es, ed = ease_info(a.ease or "QuadOut")
			local info = TweenInfo.new(span, es, ed, 0, false, delay + a.t)
			self:_tween_prop(frame, prop, b.v, info, base, scaleObj)
		end
	end
end

function Vanta:_play_anims(frame, anims, trigger)
	if not anims then return end
	for _, anim in ipairs(anims) do
		if (anim.trigger or "open") == trigger then
			self:_run_anim(frame, anim, false)
		end
	end
end

function Vanta:_bind_triggers(frame, anims)
	if not anims then return end
	for _, anim in ipairs(anims) do
		local trig = anim.trigger or "open"
		if trig == "hover" then
			frame.MouseEnter:Connect(function() self:_run_anim(frame, anim, false) end)
			frame.MouseLeave:Connect(function() self:_run_anim(frame, anim, true) end)
		elseif trig == "click" then
			frame.InputBegan:Connect(function(input)
				if is_click(input) then self:_run_anim(frame, anim, false) end
			end)
		elseif trig == "loop" then
			task.spawn(function()
				task.wait(0.2)
				while self.Gui and self.Gui.Parent do
					self:_run_anim(frame, anim, false)
					task.wait((tonumber(anim.duration) or 1) + (tonumber(anim.delay) or 0) + 0.05)
				end
			end)
		end
	end
end

-- ===========================================================================
-- Window methods
-- ===========================================================================

function Vanta:_play(kind)
	local sc = self.Spec.sounds
	if not sc or sc.enabled == false then return end
	local id = sc[kind]
	if (type(id) ~= "string" or id == "") and type(sc.map) == "table" then id = sc.map[kind] end
	if type(id) ~= "string" or id == "" then return end
	if id:match("^%d+$") then id = "rbxassetid://" .. id end
	local vol = tonumber(sc.volume) or 0.5
	task.spawn(function()
		pcall(function()
			local snd = Instance.new("Sound")
			snd.SoundId = id
			snd.Volume = vol * 2
			snd.Parent = SoundService
			snd:Play()
			task.delay(4, function()
				if snd then snd:Destroy() end
			end)
		end)
	end)
end

function Vanta:_fire(id, event, ...)
	local set = self._events[id]
	if not set or not set[event] then return end
	local args = { ... }
	for _, fn in ipairs(set[event]) do
		task.spawn(function()
			local ok, err = pcall(fn, table.unpack(args))
			if not ok then warn("[VantaUI] callback error on " .. tostring(id) .. " (" .. tostring(event) .. "): " .. tostring(err)) end
		end)
	end
end

function Vanta:_emit(el, value)
	local bind = el.bind
	if bind and bind ~= "" then
		self.Config[bind] = value
	end
	self:_fire(el.id, "Changed", value)
end

function Vanta:On(id, event, fn)
	if type(fn) ~= "function" then return self end
	self._events[id] = self._events[id] or {}
	self._events[id][event] = self._events[id][event] or {}
	table.insert(self._events[id][event], fn)
	return self
end

function Vanta:GetVar(name)
	return self.Config[name]
end

function Vanta:SetVar(name, value)
	self.Config[name] = value
	local list = self._bound[name]
	if list then
		for _, fn in ipairs(list) do pcall(fn, value) end
	end
	return self
end

function Vanta:GetElement(id)
	local r = self._registry[id]
	if not r then return nil end
	return { Set = r.set, Get = r.get, Frame = r.frame }
end

function Vanta:SetValue(id, value)
	local r = self._registry[id]
	if r and r.set then r.set(value, false) end
	return self
end

function Vanta:GetValue(id)
	local r = self._registry[id]
	if r and r.get then return r.get() end
	return nil
end

function Vanta:SelectTab(id, instant)
	local data = self._pages[id]
	if not data then return end
	local changed = self._activeTab ~= id
	for tid, d in pairs(self._pages) do d.scroll.Visible = (tid == id) end
	for tid, nav in pairs(self._nav) do nav.refresh(tid == id) end
	self._activeTab = id
	data.scroll.CanvasPosition = Vector2.new(0, 0)
	if changed and not instant then
		self:_play("click")
		for _, item in ipairs(data.items) do
			if item.frame.Visible then self:_play_anims(item.frame, item.el.anims, "open") end
		end
		if data.tab.anims then self:_play_anims(data.page, data.tab.anims, "open") end
		self:_fire("window", "TabChanged", id, data.tab.name)
	end
end

function Vanta:SetTitle(title, subtitle)
	local main = self.Root and self.Root:FindFirstChild("Main")
	local top = main and main:FindFirstChild("Topbar")
	if not top then return end
	local tl = top:FindFirstChild("Title")
	local sl = top:FindFirstChild("Subtitle")
	if tl and title then tl.Text = tostring(title) end
	if sl and subtitle then sl.Text = tostring(subtitle) end
end

function Vanta:SetAccent(hex)
	local c = from_hex(hex, self.Theme.accent)
	self.Theme.accent = c
	self.Theme.accentInk = luminance(c) > 0.62 and Color3.fromRGB(12, 12, 16) or Color3.fromRGB(255, 255, 255)
	if self.MainStroke then self.MainStroke.Color = c end
end

function Vanta:Minimize(state)
	if state == nil then state = not self._minimized end
	state = state == true
	if self._minimized == state then return end
	self._minimized = state
	if self.Side then self.Side.Visible = not state end
	if self.Content then self.Content.Visible = not state end
	tween(self.Root, 0.28, { Size = UDim2.fromOffset(self.W, state and self.TopH or self.H) }, "QuartOut")
end

function Vanta:Show()
	if self._visible == false then self:_play("open") end
	self._visible = true
	self.Root.Visible = true
	self:_play_anims(self.Root, (self.Spec.window or {}).anims, "open")
end

function Vanta:Hide()
	self._visible = false
	self:_play("close")
	self.Root.Visible = false
end

function Vanta:Toggle()
	if self._visible == false then self:Show() else self:Hide() end
end

function Vanta:Notify(info)
	info = type(info) == "table" and info or { text = tostring(info or "") }
	local T = self.Theme
	local title = tostring(info.title or "Notification")
	local text = tostring(info.text or "")
	local duration = tonumber(info.duration) or 4
	local tone = tone_of(self, info.tone or "accent")
	if not self._toasts or not self._toasts.Parent then
		self._toasts = create("Frame", { Name = "VantaToasts", BackgroundTransparency = 1, BorderSizePixel = 0, AnchorPoint = Vector2.new(1, 0), Position = UDim2.new(1, -18, 0, 18), Size = UDim2.fromOffset(292, 10), ZIndex = 200, Parent = self.Gui })
		create("UIListLayout", { Padding = UDim.new(0, 8), SortOrder = Enum.SortOrder.LayoutOrder, HorizontalAlignment = Enum.HorizontalAlignment.Right, Parent = self._toasts })
	end
	self._toastSeq = (self._toastSeq or 0) + 1
	local toast = create("Frame", { Name = "Toast", BackgroundColor3 = T.surface, BorderSizePixel = 0, Size = UDim2.fromOffset(292, 0), ClipsDescendants = true, LayoutOrder = self._toastSeq, ZIndex = 201, Parent = self._toasts })
	create("UICorner", { CornerRadius = UDim.new(0, T.radius), Parent = toast })
	create("UIStroke", { Color = tone, Thickness = 1, Transparency = 0.45, Parent = toast })
	local barX = create("Frame", { BackgroundColor3 = tone, BorderSizePixel = 0, Size = UDim2.new(0, 3, 1, 0), ZIndex = 202, Parent = toast })
	create("TextLabel", { BackgroundTransparency = 1, Position = UDim2.fromOffset(16, 10), Size = UDim2.new(1, -28, 0, 16), Font = font_of(T.font, true), TextSize = 13, TextColor3 = T.text, Text = title, TextXAlignment = Enum.TextXAlignment.Left, ZIndex = 202, Parent = toast })
	create("TextLabel", { BackgroundTransparency = 1, Position = UDim2.fromOffset(16, 28), Size = UDim2.new(1, -28, 0, 30), Font = font_of(T.font), TextSize = 11, TextColor3 = T.muted, Text = text, TextWrapped = true, TextXAlignment = Enum.TextXAlignment.Left, TextYAlignment = Enum.TextYAlignment.Top, ZIndex = 202, Parent = toast })
	tween(toast, 0.3, { Size = UDim2.fromOffset(292, 64) }, "BackOut")
	self:_play("notify")
	task.delay(math.max(0.8, duration), function()
		if not toast or not toast.Parent then return end
		toast.ClipsDescendants = true
		tween(toast, 0.22, { Size = UDim2.fromOffset(292, 0), BackgroundTransparency = 1 }, "QuadIn")
		task.wait(0.28)
		if toast then toast:Destroy() end
	end)
end

function Vanta:Destroy()
	for _, c in ipairs(self._conns) do pcall(function() c:Disconnect() end) end
	self._conns = {}
	if self.Gui then pcall(function() self.Gui:Destroy() end) end
end

-- ===========================================================================
-- Constructor
-- ===========================================================================

function Vanta:Create(spec)
	spec = type(spec) == "table" and spec or {}
	local win = setmetatable({}, Vanta)
	win.Spec = spec
	win.Theme = build_theme(spec.theme)
	win.FontName = win.Theme.font
	win.Config = {}
	win._registry = {}
	win._events = {}
	win._conns = {}
	win._bound = {}
	win._pages = {}
	win._nav = {}
	win._tabOrder = {}
	win._bases = {}
	win._visible = true
	win._minimized = false

	for _, v in ipairs(spec.variables or {}) do
		local def = v.default
		if v.type == "color" then def = from_hex(tostring(def or "#7c5cff"))
		elseif v.type == "key" then def = key_value(def)
		elseif v.type == "number" then def = tonumber(def) or 0
		elseif v.type == "bool" then def = def == true
		elseif v.type == "list" then def = (type(def) == "table") and def or {}
		elseif v.type == "string" then def = tostring(def or "") end
		win.Config[v.name] = def
	end

	build_window(win)

	for _, id in ipairs(win._tabOrder) do
		win:_relayout(id, "")
	end

	win:SelectTab(win._tabOrder[1], true)

	for _, id in ipairs(win._tabOrder) do
		local data = win._pages[id]
		for _, item in ipairs(data.items) do
			win:_bind_triggers(item.frame, item.el.anims)
		end
		win:_bind_triggers(data.page, data.tab.anims)
	end

	local W = spec.window or {}
	if W.anims then
		win:_bind_triggers(win.Root, W.anims)
		win:_play_anims(win.Root, W.anims, "open")
	end

	-- Play open animations for the first page.
	local first = win._pages[win._activeTab]
	if first then
		for _, item in ipairs(first.items) do
			if item.frame.Visible then win:_play_anims(item.frame, item.el.anims, "open") end
		end
		if first.tab.anims then win:_play_anims(first.page, first.tab.anims, "open") end
	end

	-- Toggle key
	local keyName = tostring(W.toggleKey or ""):gsub("%s", "")
	if keyName ~= "" then
		local ok, kc = pcall(function() return Enum.KeyCode[keyName] end)
		if ok and kc then
			win._conns[#win._conns + 1] = UserInputService.InputBegan:Connect(function(input, gp)
				if gp then return end
				if input.KeyCode == kc then win:Toggle() end
			end)
		end
	end

	task.spawn(function()
		task.wait(0.1)
		win:_fire("window", "Ready", win)
	end)

	return win
end

return Vanta
`;

export const RUNTIME_VERSION = '1.0.0';
